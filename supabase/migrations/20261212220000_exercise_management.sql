-- Keep the lock, snapshot and permission change atomic even with statement-at-a-time runners.
do $migration$
begin
-- Retire only the remaining original seed definitions. Seven mapped IDs are
-- reused by Free Exercise DB on first import. Never retire an assigned program's exercise.
lock table public.exercises in exclusive mode;
with seed(name_en,name_nl,category,muscles,equipment,fields) as (values
  ('Bench press', 'Bankdrukken', 'strength', array['chest', 'triceps'], array['barbell', 'bench'], array['reps', 'weight']),
  ('Back squat', 'Squat met halter', 'strength', array['quadriceps', 'glutes'], array['barbell'], array['reps', 'weight']),
  ('Deadlift', 'Deadlift', 'strength', array['hamstrings', 'back'], array['barbell'], array['reps', 'weight']),
  ('Overhead press', 'Schouderdrukken', 'strength', array['shoulders'], array['barbell'], array['reps','weight']),
  ('Assisted pull-up', 'Geassisteerd optrekken', 'calisthenics', array['back', 'biceps'], array['machine'], array['reps','assistance']),
  ('Pistol squat', 'Pistol squat', 'calisthenics', array['quadriceps'], array[]::text[], array['left_reps', 'right_reps']),
  ('Tuck planche', 'Tuck planche', 'calisthenics', array['shoulders','core'], array[]::text[], array['hold']),
  ('Front lever hold', 'Front lever vasthouden', 'calisthenics', array['back','core'], array['pullup-bar'], array['hold']),
  ('Running', 'Hardlopen', 'endurance', array['quadriceps'], array[]::text[], array['distance','duration']),
  ('Cycling', 'Fietsen', 'endurance', array['quadriceps'], array['bike'], array['distance','duration']),
  ('Wall balls', 'Wall balls', 'hyrox', array['quadriceps','shoulders'], array['ball'], array['reps','weight']),
  ('Farmer’s carry', 'Farmer’s carry', 'hyrox', array['forearms','core'], array['kettlebells'], array['weight','distance','duration']),
  ('Box jump', 'Boxsprong', 'functional', array['quadriceps'], array['box'], array['reps','height']),
  ('Kettlebell swing', 'Kettlebell swing', 'functional', array['hamstrings','glutes'], array['kettlebells'], array['reps','weight']),
  ('Dumbbell row', 'Dumbbell row', 'strength', array['back','biceps'], array['dumbbells'], array['left_reps','right_reps','left_weight','right_weight']),
  ('Deep squat hold', 'Diepe squat vasthouden', 'mobility', array['quadriceps'], array[]::text[], array['hold'])
), candidates as (
  select e.id, count(*) over (partition by e.name_en) as matches
  from public.exercises e
  join private.exercise_names_backup b on b.id=e.id and b.name_en=e.name_en
  join seed s on s.name_en=e.name_en and b.name_nl=s.name_nl and e.category=s.category
    and e.muscle_groups=s.muscles and e.equipment=s.equipment and e.fields=s.fields
  where e.owner_id is null and e.source='fitfood' and not e.customized and e.archived_at is null
    and e.rest_seconds=90 and e.instructions='{}' and e.images='{}' and e.notes is null
    and e.primary_muscles='{}' and e.secondary_muscles='{}'
    and e.level is null and e.force is null and e.mechanic is null
)
update public.exercises e set archived_at=now(), updated_at=now()
from candidates c where c.id=e.id and c.matches=1
  and not exists (
    select from public.training_programs p where p.templates @> jsonb_build_array(
      jsonb_build_object('exercises',jsonb_build_array(jsonb_build_object('exercise_id',e.id))))
  );

-- Capture today's text once, including empty steps. On a fresh database the
-- initial import of a mapped seed establishes its imported text separately.
create table private.exercise_original_text (
  exercise_id uuid not null references public.exercises on delete cascade,
  source text not null,
  name_en text not null,
  instructions text[] not null,
  notes text,
  primary key(exercise_id,source)
);
revoke all on private.exercise_original_text from public,anon,authenticated,service_role;
insert into private.exercise_original_text
  select id,source,name_en,instructions,notes from public.exercises where archived_at is null;

create function private.capture_exercise_text() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into private.exercise_original_text values
    (new.id,new.source,new.name_en,new.instructions,new.notes)
    on conflict do nothing;
  return new;
end $$;
revoke all on function private.capture_exercise_text() from public,anon,authenticated;
create trigger capture_exercise_text after insert or update of instructions on public.exercises
  for each row execute function private.capture_exercise_text();

-- Keep the existing ownership, image validation and archive checks behind
-- the same role check for both normal saves and text restoration.
alter function public.save_exercise(uuid,jsonb) set schema private;
revoke all on function private.save_exercise(uuid,jsonb) from public,anon,authenticated,service_role;

create function public.save_exercise(p_id uuid,p_data jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  original private.exercise_original_text;
begin
  perform 1 from private.account_controls where user_id=actor and status='active' for share;
  if not found then raise exception 'Account restricted' using errcode='42501'; end if;
  perform 1 from private.user_roles where user_id=actor and role in ('trainer','admin') for share;
  if not found then raise exception 'Trainer or administrator required' using errcode='42501'; end if;

  if p_data->>'restore_text'='true' then
    select t.* into original from public.exercises e
    join private.exercise_original_text t on t.exercise_id=e.id and t.source=e.source
    where e.id=p_id and e.archived_at is null and (e.owner_id is null or e.owner_id=actor)
    for update of e;
    if not found then raise exception 'Exercise unavailable' using errcode='42501'; end if;
    if exists(select from public.exercises e where id=p_id and
        (e.name_en,e.instructions,e.notes) is not distinct from
        (original.name_en,original.instructions,original.notes)) then return p_id; end if;
    return private.save_exercise(p_id,jsonb_build_object(
      'name_en',original.name_en,'instructions',original.instructions,'notes',original.notes));
  end if;
  return private.save_exercise(p_id,p_data);
end $$;
revoke all on function public.save_exercise(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_exercise(uuid,jsonb) to authenticated;
end $migration$;
