-- Only exact, unique original seed definitions qualify for replacement.
create table private.exercise_seed_matches (
  source_id text primary key, exercise_id uuid unique references public.exercises on delete cascade
);
revoke all on private.exercise_seed_matches from public,anon,authenticated;
insert into private.exercise_seed_matches
select seed.source_id,(array_agg(e.id))[1] from (values
('Pullups', 'Pull-up', 'Optrekken', 'calisthenics', array['back', 'biceps'], array['pullup-bar'], array['reps']),
('Weighted_Pull_Ups', 'Weighted pull-up', 'Optrekken met gewicht', 'calisthenics', array['back', 'biceps'], array['pullup-bar'], array['reps','added_weight']),
('Pushups', 'Push-up', 'Opdrukken', 'calisthenics', array['chest','triceps'], array[]::text[], array['reps']),
('Ring_Dips', 'Ring dip', 'Dip aan ringen', 'calisthenics', array['chest','triceps'], array['rings'], array['reps']),
('Sled_Push', 'Sled push', 'Slee duwen', 'hyrox', array['quadriceps','glutes'], array['sled'], array['weight','distance','duration']),
('Plank', 'Plank', 'Plank', 'functional', array['core'], array[]::text[], array['duration']),
('Band_Pull_Apart', 'Band pull-apart', 'Band uit elkaar trekken', 'mobility', array['shoulders'], array['band'], array['reps','band'])
) seed(source_id,name_en,name_nl,category,muscles,equipment,fields)
join public.exercises e on e.name_en=seed.name_en and e.name_nl=seed.name_nl and e.category=seed.category
  and e.muscle_groups=seed.muscles and e.equipment=seed.equipment and e.fields=seed.fields
where e.owner_id is null and e.archived_at is null and e.instructions is null
group by seed.source_id having count(*)=1;

-- Preserve legacy values for controlled rollback and keep workout history independent.
create table private.exercise_names_backup (
  id uuid primary key references public.exercises on delete cascade,
  name_en text not null, name_nl text
);
revoke all on private.exercise_names_backup from public, anon, authenticated;
insert into private.exercise_names_backup select id,name_en,name_nl from public.exercises;
do $$ begin
  if exists(select from public.exercises where name_en is null or length(trim(name_en)) < 2)
  then raise exception 'Review missing English exercise names before migrating'; end if;
end $$;

create function private.exercise_list(items text[], max_size int, item_length int) returns boolean
language sql immutable set search_path='' as $$
 select cardinality(items)<=max_size and coalesce(array_ndims(items),1)=1 and
   not exists(select from unnest(items) v where v is null or length(v)>item_length)
$$;

alter table public.exercises
  drop column name_nl,
  drop constraint exercises_instructions_check,
  alter column instructions type text[] using case when instructions is null then '{}'::text[] else array[instructions] end,
  alter column instructions set default '{}',
  alter column instructions set not null,
  add column source text not null default 'fitfood',
  add column source_id text,
  add column source_commit text,
  add column source_repository text,
  add column imported_at timestamptz,
  add column updated_at timestamptz not null default now(),
  add column level text check (level in ('beginner','intermediate','expert')),
  add column force text check (force in ('push','pull','static')),
  add column mechanic text check (mechanic in ('compound','isolation')),
  add column primary_muscles text[] not null default '{}',
  add column secondary_muscles text[] not null default '{}',
  add column images text[] not null default '{}',
  add column image_manifest jsonb not null default '[]',
  add column notes text check(length(notes)<=2000),
  add column verification text not null default 'needs_review' check (verification in ('imported','needs_review','reviewed')),
  add column reviewed_at timestamptz,
  add column customized boolean not null default false,
  add constraint exercise_identity unique(source,source_id),
  add constraint exercise_source check (
    (source='fitfood' and source_id is null) or
    (source='free-exercise-db' and owner_id is null and source_id is not null and source_id ~ '^[A-Za-z0-9_-]+$'
    and source_commit is not null and source_commit ~ '^[a-f0-9]{40}$' and imported_at is not null and level is not null)),
  add constraint exercise_limits check (
    private.exercise_list(images,30,256) and private.exercise_list(primary_muscles,30,80)
    and private.exercise_list(secondary_muscles,30,80) and private.exercise_list(equipment,30,600)
    and private.exercise_list(instructions,100,10000) and length(instructions::text)<=30000
    and private.exercise_list(fields,17,30));

create index exercise_primary on public.exercises using gin(primary_muscles);
create index exercise_secondary on public.exercises using gin(secondary_muscles);
create index exercise_equipment on public.exercises using gin(equipment);
create index exercise_category on public.exercises(category,level) where archived_at is null;
create index exercise_recent on public.exercises(created_at desc,id) where archived_at is null;
create function private.exercise_words(n text,c text,p text[],s text[],m text[],e text[]) returns text
language sql immutable set search_path='' as $$
 select concat_ws(' ',n,c,array_to_string(p,' '),array_to_string(s,' '),array_to_string(m,' '),array_to_string(e,' '))
$$;
alter table public.exercises add column search_words text generated always as
 (private.exercise_words(name_en,category,primary_muscles,secondary_muscles,muscle_groups,equipment)) stored;
do $$ begin
  if exists(select from pg_available_extensions where name='pg_trgm') then
    create extension if not exists pg_trgm;
    create index exercise_search on public.exercises using gin(search_words gin_trgm_ops);
  end if;
end $$;


create table public.exercise_favorites (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  exercise_id uuid not null references public.exercises on delete cascade,
  primary key(user_id,exercise_id)
);
alter table public.exercise_favorites enable row level security;
revoke all on public.exercise_favorites from public, anon, authenticated;
grant select,insert,delete on public.exercise_favorites to authenticated;
create policy "Own exercise favorites" on public.exercise_favorites to authenticated
  using (user_id=auth.uid() and private.account_active())
  with check(user_id=auth.uid() and private.account_active() and exists (
    select from public.exercises e where id=exercise_id and archived_at is null and (owner_id is null or owner_id=auth.uid())
  ));

-- Private objects. Only trusted import or validated upload services can write.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
      values('exercise-images','exercise-images',false,5242880,array['image/jpeg','image/webp']);
    create policy "Read visible exercise media" on storage.objects for select to authenticated
      using(bucket_id='exercise-images' and private.account_active() and
        (name like 'user/'||auth.uid()::text||'/%' or exists (
          select from public.exercises e where storage.objects.name=any(e.images)
            or replace(storage.objects.name,'.thumb.webp','.jpg')=any(e.images)
        )));
  end if;
end $$;

create table private.exercise_reviews(
 exercise_id uuid references public.exercises on delete cascade,
 reviewer uuid references auth.users on delete set null,
 reviewed_at timestamptz not null default now()
);
revoke all on private.exercise_reviews from public,anon,authenticated;

create or replace function public.save_exercise(p_id uuid,p_data jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  input public.exercises;
  old_row public.exercises;
  manager boolean;
  saved uuid;
  path text;
begin
  perform 1 from private.account_controls where user_id=actor and status='active' for share;
  if not found then raise exception 'Account restricted' using errcode='42501'; end if;
  manager := private.has_role('admin') or private.has_role('trainer');
  if p_id is not null then
    select * into old_row from public.exercises where id=p_id and archived_at is null
      and (owner_id=actor or (owner_id is null and manager)) for update;
    if not found then raise exception 'Exercise unavailable' using errcode='42501'; end if;
    if p_data->>'archive'='true' then
      if exists(select from public.training_programs p where archived_at is null and
        p.templates @> jsonb_build_array(jsonb_build_object('exercises',jsonb_build_array(jsonb_build_object('exercise_id',p_id))))) then
        raise exception 'Exercise in use' using errcode='23503';
      end if;
      update public.exercises set archived_at=now(),updated_at=now(),customized=true where id=p_id;
      return p_id;
    end if;
  elsif p_data->>'global'='true' and not manager then
    raise exception 'Manager required' using errcode='42501';
  end if;
  input := jsonb_populate_record(old_row,p_data);
  input.images := coalesce(input.images,'{}');
  foreach path in array input.images loop
    if path is null then raise exception 'Invalid image'; end if;
    if path=any(coalesce(old_row.images,'{}')) then continue; end if;
    if path !~ ('^user/'||actor::text||'/[a-f0-9-]{36}[.]jpg$') then raise exception 'Invalid image'; end if;
    if not exists(select from storage.objects where bucket_id='exercise-images' and name=path) then raise exception 'Missing image'; end if;
  end loop;
  if p_id is null then
    insert into public.exercises(owner_id,name_en,category,muscle_groups,equipment,instructions,fields,rest_seconds,
      level,force,mechanic,primary_muscles,secondary_muscles,images,notes)
    values(case when p_data->>'global'='true' then null else actor end,trim(input.name_en),trim(input.category),
      '{}',coalesce(input.equipment,'{}'),coalesce(input.instructions,'{}'),input.fields,input.rest_seconds,
      input.level,input.force,input.mechanic,coalesce(input.primary_muscles,'{}'),coalesce(input.secondary_muscles,'{}'),input.images,input.notes)
    returning id into saved;
    return saved;
  end if;
  update public.exercises set name_en=trim(input.name_en),category=trim(input.category),equipment=input.equipment,
    instructions=input.instructions,fields=input.fields,rest_seconds=input.rest_seconds,level=input.level,force=input.force,
    mechanic=input.mechanic,primary_muscles=input.primary_muscles,secondary_muscles=input.secondary_muscles,
    images=input.images,notes=input.notes,updated_at=now(),customized=true,
    verification=case when private.has_role('admin') and p_data->>'review'='true' then 'reviewed' else 'needs_review' end,
    reviewed_at=case when private.has_role('admin') and p_data->>'review'='true' then now() end
    where id=p_id;
  if private.has_role('admin') and p_data->>'review'='true' then
    insert into private.exercise_reviews(exercise_id,reviewer) values(p_id,actor);
  end if;
  return p_id;
end $$;

create or replace function public.save_program(p_id uuid, p_name text, p_description text, p_templates jsonb, p_archive boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  template jsonb;
  exercise jsonb;
  f public.exercises;
  saved uuid;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for share;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
  if p_archive and p_id is not null then
    update public.training_programs set archived_at = now(), updated_at = now() where owner_id = actor and id = p_id returning id into saved;
    if not found then raise exception 'Program unavailable' using errcode = '42501'; end if;
    return saved;
  end if;
  if jsonb_typeof(p_templates) is distinct from 'array' or jsonb_array_length(p_templates) not between 1 and 24 then
    raise exception 'Invalid templates' using errcode = '22023';
  end if;
  for template in select value from jsonb_array_elements(p_templates) loop
    if coalesce(char_length(btrim(template->>'name')), 0) not between 2 and 120 or coalesce(template->>'id', '') !~ '^[0-9a-f-]{36}$' or
       jsonb_typeof(template->'exercises') is distinct from 'array' or jsonb_array_length(template->'exercises') not between 1 and 40 or
       coalesce(char_length(template->>'warmup'), 0) > 500 or coalesce(char_length(template->>'cooldown'), 0) > 500 then
      raise exception 'Invalid template' using errcode = '22023';
    end if;
    for exercise in select value from jsonb_array_elements(template->'exercises') loop
      select * into f from public.exercises where id = (exercise->>'exercise_id')::uuid and archived_at is null and (owner_id = actor or owner_id is null) for share;
      if not found or coalesce(exercise->>'id', '') !~ '^[0-9a-f-]{36}$' or
         jsonb_typeof(exercise->'sets') is distinct from 'array' or jsonb_array_length(exercise->'sets') not between 1 and 20 or
         coalesce(char_length(exercise->>'notes'), 0) > 500 or coalesce((exercise->>'rest_seconds')::integer, 0) not between 0 and 900 then
        raise exception 'Invalid template exercise' using errcode = '22023';
      end if;
      if exercise ? 'fields' then
        f.fields := array(select jsonb_array_elements_text(exercise->'fields'));
        if not private.exercise_list(f.fields,17,30) or cardinality(f.fields)=0 or not f.fields <@ array[
          'reps','weight','added_weight','assistance','bodyweight','duration','hold','distance','height',
          'band','left_reps','right_reps','left_weight','right_weight','rpe','rir','tempo'
        ] then raise exception 'Invalid tracking fields' using errcode='22023'; end if;
      end if;
      if exists (select 1 from jsonb_array_elements(exercise->'sets') s where not private.measurements_valid(f.fields, s)) then
        raise exception 'Invalid prescribed measurements' using errcode = '22023';
      end if;
    end loop;
  end loop;
  if p_id is null then
    insert into public.training_programs (owner_id, name, description, templates)
      values (actor, btrim(p_name), nullif(btrim(p_description), ''), p_templates) returning id into saved;
  else
    update public.training_programs set name = btrim(p_name), description = nullif(btrim(p_description), ''),
      templates = p_templates, updated_at = now() where id = p_id and owner_id = actor and archived_at is null returning id into saved;
    if not found then raise exception 'Program unavailable' using errcode = '42501'; end if;
  end if;
  return saved;
end;
$$;

create or replace function public.start_workout(p_title text, p_program uuid default null, p_template text default null, p_source uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  selected jsonb;
  planned jsonb := '[]'::jsonb;
  performed jsonb := '[]'::jsonb;
  workout_id uuid;
  zone text;
  workout_name text := p_title;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for share;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
  select timezone into zone from public.profiles where user_id = actor;
  if p_program is not null then
    select t.value into selected from public.training_programs p, lateral jsonb_array_elements(p.templates) t
      where p.id = p_program and p.owner_id = actor and p.archived_at is null and t.value->>'id' = p_template;
    if not found then raise exception 'Template unavailable' using errcode = '42501'; end if;
    workout_name := selected->>'name';
    select jsonb_agg(jsonb_build_object(
      'id', x.value->>'id', 'exercise_id', f.id, 'name_en', f.name_en, 'fields', coalesce(x.value->'fields',to_jsonb(f.fields)),
      'rest_seconds', coalesce((x.value->>'rest_seconds')::integer, f.rest_seconds),
      'notes', x.value->>'notes', 'sets', x.value->'sets'
    ) order by x.ordinality) into planned
      from jsonb_array_elements(selected->'exercises') with ordinality x(value, ordinality)
      join public.exercises f on f.id = (x.value->>'exercise_id')::uuid and f.archived_at is null and (f.owner_id = actor or f.owner_id is null);
    if coalesce(jsonb_array_length(planned), 0) <> jsonb_array_length(selected->'exercises') then
      raise exception 'Template exercise unavailable' using errcode = '22023';
    end if;
  elsif p_source is not null then
    select w.title, coalesce((
      select jsonb_agg((x.value - 'name_nl') || jsonb_build_object(
        'sets', coalesce((select jsonb_agg(s.value->'actual' order by s.ordinality)
            from jsonb_array_elements(x.value->'sets') with ordinality s(value, ordinality)
            where s.value->>'status' = 'completed'), '[{}]'::jsonb)
      ) order by x.ordinality) from jsonb_array_elements(w.actual) with ordinality x(value, ordinality)
    ), '[]'::jsonb)
    into workout_name, planned from public.workouts w where w.id = p_source and w.owner_id = actor and w.status = 'completed';
    if not found then raise exception 'Workout unavailable' using errcode = '42501'; end if;
  end if;
  select coalesce(jsonb_agg((x.value - 'notes') || jsonb_build_object('sets', (
    select jsonb_agg(jsonb_build_object('status', 'pending', 'actual', s.value) order by s.ordinality)
    from jsonb_array_elements(x.value->'sets') with ordinality s(value, ordinality)
  )) order by x.ordinality), '[]'::jsonb) into performed
  from jsonb_array_elements(planned) with ordinality x(value, ordinality);
  insert into public.workouts (owner_id, title, workout_day, program_id, prescription, actual)
    values (actor, btrim(workout_name), (now() at time zone zone)::date, p_program, planned, performed) returning id into workout_id;
  return workout_id;
end;
$$;

create or replace function public.save_workout(p_id uuid, p_revision integer, p_day date, p_title text, p_notes text, p_actual jsonb, p_finish boolean, p_subject uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  subject uuid := coalesce(p_subject, actor);
  w public.workouts;
  f public.exercises;
  exercise jsonb;
  normalized jsonb := '[]'::jsonb;
  existing jsonb;
  supported text[];
begin
  perform private.lock_fitness_subject(subject);
  select * into w from public.workouts where id = p_id and owner_id = subject for update;
  if not found then raise exception 'Workout unavailable' using errcode = '42501'; end if;
  if actor <> subject and (w.status <> 'completed' or p_finish is distinct from false) then
    raise exception 'Workout unavailable for correction' using errcode = '42501';
  end if;
  if w.revision is distinct from p_revision then raise exception 'Workout changed' using errcode = '40001'; end if;
  if jsonb_typeof(p_actual) is distinct from 'array' or jsonb_array_length(p_actual) > 60 then
    raise exception 'Invalid actual measurements' using errcode = '22023';
  end if;
  for exercise in select value from jsonb_array_elements(p_actual) loop
    if coalesce(exercise->>'id', '') !~ '^[0-9a-f-]{36}$' then
      raise exception 'Invalid exercise ID' using errcode = '22023';
    end if;
    select value into existing from jsonb_array_elements(w.actual || w.prescription)
      where value->>'id' = exercise->>'id' and value->>'exercise_id' = exercise->>'exercise_id' limit 1;
    if existing is null then
      select * into f from public.exercises where id = (exercise->>'exercise_id')::uuid and archived_at is null and (owner_id = subject or owner_id is null);
      if not found then raise exception 'Exercise unavailable' using errcode = '42501'; end if;
      supported := f.fields;
      existing := jsonb_build_object('id', exercise->>'id', 'exercise_id', f.id, 'name_en', f.name_en, 'fields', f.fields, 'rest_seconds', f.rest_seconds);
    else
      supported := array(select jsonb_array_elements_text(existing->'fields'));
    end if;
    if jsonb_typeof(exercise->'sets') is distinct from 'array' or jsonb_array_length(exercise->'sets') > 40 or
       coalesce(char_length(exercise->>'notes'), 0) > 500 then
      raise exception 'Invalid workout exercise' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(exercise->'sets') s where
      coalesce(s->>'status', '') not in ('pending','completed','skipped') or
      not private.measurements_valid(supported, s->'actual') or coalesce(char_length(s->>'notes'), 0) > 300) then
      raise exception 'Invalid workout set' using errcode = '22023';
    end if;
    normalized := normalized || jsonb_build_array(existing || jsonb_build_object('sets', exercise->'sets', 'notes', exercise->>'notes'));
  end loop;
  update public.workouts set title = btrim(p_title), workout_day = p_day, notes = nullif(btrim(p_notes), ''),
    actual = normalized, status = case when p_finish then 'completed' else w.status end,
    finished_at = case when p_finish then coalesce(w.finished_at, now()) else w.finished_at end,
    revision = w.revision + 1, updated_at = now() where id = p_id;
  if actor <> subject then
    insert into private.audit_logs (actor_id, subject_id, action, resource_id)
      values (actor, subject, 'trainer_workout_corrected', p_id);
  end if;
  return w.revision + 1;
end;
$$;

create or replace function public.assign_program(p_relation uuid, p_program uuid) returns uuid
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
          insert into public.exercises (owner_id, name_en, level,force,mechanic,primary_muscles,secondary_muscles,images,category, muscle_groups, equipment, instructions, fields, rest_seconds)
            values (subject, e.name_en, e.level,e.force,e.mechanic,e.primary_muscles,e.secondary_muscles,e.images,e.category, e.muscle_groups, e.equipment, e.instructions, e.fields, e.rest_seconds)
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
-- Only the operator's server-side importer can submit source rows.
create function public.import_exercise_batch(batch jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare affected integer;
begin
  if jsonb_array_length(batch) not between 1 and 50 then raise exception 'Invalid batch'; end if;
  -- Attach the import identity without changing UUID, rest or tracking fields.
  update public.exercises e set source='free-exercise-db',source_id=m.source_id,
    source_commit=r.source_commit,source_repository='https://github.com/yuhonas/free-exercise-db',
    level=r.level,imported_at=now(),muscle_groups='{}'
  from private.exercise_seed_matches m join jsonb_populate_recordset(null::public.exercises,batch) r on r.source_id=m.source_id
  where e.id=m.exercise_id and e.source='fitfood' and not e.customized and e.archived_at is null
    and not exists(select from public.exercises x where x.source_id=m.source_id);
  insert into public.exercises as e(owner_id,source,source_id,source_commit,source_repository,imported_at,
    name_en,category,level,force,mechanic,primary_muscles,secondary_muscles,equipment,instructions,
    images,image_manifest,fields,verification)
  select null,'free-exercise-db',r.source_id,r.source_commit,'https://github.com/yuhonas/free-exercise-db',now(),
    r.name_en,r.category,r.level,r.force,r.mechanic,r.primary_muscles,r.secondary_muscles,r.equipment,r.instructions,
    r.images,r.image_manifest,r.fields,r.verification
  from jsonb_populate_recordset(null::public.exercises,batch) r
  on conflict (source,source_id) do update set
    source_commit=excluded.source_commit,imported_at=now(),updated_at=now(),name_en=excluded.name_en,
    category=excluded.category,level=excluded.level,force=excluded.force,mechanic=excluded.mechanic,
    primary_muscles=excluded.primary_muscles,secondary_muscles=excluded.secondary_muscles,
    equipment=excluded.equipment,instructions=excluded.instructions,images=excluded.images,image_manifest=excluded.image_manifest
  where not e.customized and e.verification<>'reviewed' and e.archived_at is null
    and (e.source_commit,e.images,e.image_manifest,e.name_en,e.instructions) is distinct from (excluded.source_commit,excluded.images,excluded.image_manifest,excluded.name_en,excluded.instructions);
  get diagnostics affected=row_count;
  return affected;
end $$;
revoke all on function public.import_exercise_batch(jsonb) from public,anon,authenticated;
grant execute on function public.import_exercise_batch(jsonb) to service_role;

-- The browser can review and apply only operator-staged, validated content.
create table private.exercise_imports(
 id uuid primary key default gen_random_uuid(),
 staged_at timestamptz not null default now(),
 items jsonb not null check(jsonb_array_length(items) between 1 and 10000),
 report jsonb not null,
 applied_at timestamptz,
 applied_by uuid references auth.users on delete set null,
 affected integer
);
revoke all on private.exercise_imports from public,anon,authenticated;

create function public.exercise_seed_matches() returns table(exercise_id uuid,matched text)
language sql security definer set search_path='' as $$
 select exercise_id,source_id from private.exercise_seed_matches
$$;
create function public.stage_exercise_import(items jsonb,report jsonb) returns uuid
language sql security definer set search_path='' as $$
 insert into private.exercise_imports(items,report) values ($1,$2) returning id
$$;
revoke all on function public.exercise_seed_matches(),public.stage_exercise_import(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.exercise_seed_matches(),public.stage_exercise_import(jsonb,jsonb) to service_role;
grant select on public.exercises to service_role;

create function public.review_exercise_import(approval uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 job private.exercise_imports;
 changes integer := 0;
 batch jsonb;
 planned integer;
 conflicts integer;
begin
 perform 1 from private.account_controls where user_id=auth.uid() and status='active' for share;
 if not found or not private.has_role('admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 select * into job from private.exercise_imports order by staged_at desc limit 1 for update;
 if not found then return null; end if;
 if approval is not null then
   if approval<>job.id then raise exception 'Recheck import'; end if;
   if job.applied_at is null then
     for batch in select jsonb_agg(value order by ordinality) from jsonb_array_elements(job.items) with ordinality
       group by (ordinality-1)/50 loop
       changes:=changes+public.import_exercise_batch(batch);
     end loop;
     update private.exercise_imports set affected=changes,applied_at=now(),applied_by=auth.uid()
       where id=job.id returning * into job;
   end if;
 end if;
 select count(*) filter(where e.id is null),
        count(*) filter(where e.customized or e.archived_at is not null or e.verification='reviewed')
   into planned,conflicts from jsonb_array_elements(job.items) r
   left join private.exercise_seed_matches m on m.source_id=r->>'source_id'
   left join public.exercises e on e.source_id=r->>'source_id' or (e.id=m.exercise_id and e.source='fitfood');
 return job.report||jsonb_build_object('id',job.id,'written',job.affected,'create',planned,'locked',conflicts);
end $$;
revoke all on function public.review_exercise_import(uuid) from public,anon,authenticated;
grant execute on function public.review_exercise_import(uuid) to authenticated;
