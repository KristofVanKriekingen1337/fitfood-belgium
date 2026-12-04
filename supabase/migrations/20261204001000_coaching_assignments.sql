alter table public.training_programs
  add column assigned_by uuid references auth.users(id) on delete set null,
  add column assigned_at timestamptz;

alter table public.notifications drop constraint notifications_event_check;
alter table public.notifications add constraint notifications_event_check check (event in (
  'requested','accepted','rejected','disconnected','trainer_approved','trainer_rejected','trainer_revoked',
  'trainer_applied','program_assigned','trainer_diary_changed','trainer_targets_changed'
));

create function public.assign_program(p_relation uuid, p_program uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  subject uuid;
  source public.training_programs;
  e public.exercises;
  template jsonb;
  exercise jsonb;
  copied_exercises jsonb;
  copied_templates jsonb := '[]'::jsonb;
  substitutions jsonb := '{}'::jsonb;
  new_exercise uuid;
  saved uuid;
begin
  select trainee_id into subject from public.trainer_relationships where id = p_relation and trainer_id = actor and status = 'accepted';
  if not found then raise exception 'Relationship unavailable' using errcode = '42501'; end if;
  perform private.lock_fitness_subject(subject);
  if not private.coaching_access(subject, p_relation) then raise exception 'Relationship unavailable' using errcode = '42501'; end if;
  select * into source from public.training_programs where id = p_program and owner_id = actor and archived_at is null for share;
  if not found then raise exception 'Program unavailable' using errcode = '42501'; end if;
  for template in select value from jsonb_array_elements(source.templates) loop
    copied_exercises := '[]'::jsonb;
    for exercise in select value from jsonb_array_elements(template->'exercises') loop
      select * into e from public.exercises where id = (exercise->>'exercise_id')::uuid
        and (owner_id = actor or owner_id is null) and archived_at is null for share;
      if not found then raise exception 'Exercise unavailable' using errcode = '22023'; end if;
      new_exercise := e.id;
      if e.owner_id is not null then
        new_exercise := (substitutions->>e.id::text)::uuid;
        if new_exercise is null then
          insert into public.exercises (owner_id, name_en, name_nl, category, muscle_groups, equipment, instructions, fields, rest_seconds)
            values (subject, e.name_en, e.name_nl, e.category, e.muscle_groups, e.equipment, e.instructions, e.fields, e.rest_seconds)
            returning id into new_exercise;
          substitutions := substitutions || jsonb_build_object(e.id::text, new_exercise);
        end if;
      end if;
      copied_exercises := copied_exercises || jsonb_build_array(exercise || jsonb_build_object('id', gen_random_uuid(), 'exercise_id', new_exercise));
    end loop;
    copied_templates := copied_templates || jsonb_build_array(template || jsonb_build_object('id', gen_random_uuid(), 'exercises', copied_exercises));
  end loop;
  insert into public.training_programs (owner_id, name, description, templates, assigned_by, assigned_at)
    values (subject, source.name, source.description, copied_templates, actor, now()) returning id into saved;
  insert into private.audit_logs (actor_id, subject_id, action, resource_id)
    values (actor, subject, 'program_assigned', saved);
  insert into public.notifications (owner_id, event) values (subject, 'program_assigned');
  return saved;
end;
$$;
revoke execute on function public.assign_program(uuid, uuid) from public, anon, authenticated;
grant execute on function public.assign_program(uuid, uuid) to authenticated;

create function private.notify_coaching_changes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.actor_id <> new.subject_id then
    if new.action = 'nutrition_targets_changed' then
      insert into public.notifications (owner_id, event) values (new.subject_id, 'trainer_targets_changed');
    elsif new.action in ('trainer_diary_created','trainer_diary_updated','trainer_diary_deleted') then
      insert into public.notifications (owner_id, event) values (new.subject_id, 'trainer_diary_changed');
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function private.notify_coaching_changes() from public, anon, authenticated;
create trigger notify_coaching_changes after insert on private.audit_logs
  for each row execute function private.notify_coaching_changes();
