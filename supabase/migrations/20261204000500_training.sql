create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references auth.users(id) on delete cascade,
  name_en text not null check (char_length(btrim(name_en)) between 2 and 100),
  name_nl text check (char_length(name_nl) <= 100),
  category text not null check (char_length(btrim(category)) between 2 and 80),
  muscle_groups text[] not null default '{}',
  equipment text[] not null default '{}',
  instructions text check (char_length(instructions) <= 2000),
  fields text[] not null check (cardinality(fields) between 1 and 17 and fields <@ array[
    'reps','weight','added_weight','assistance','bodyweight','duration','hold','distance','height',
    'band','left_reps','right_reps','left_weight','right_weight','rpe','rir','tempo'
  ]),
  rest_seconds integer not null default 90 check (rest_seconds between 0 and 900),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index exercises_owner_name_idx on public.exercises (owner_id, name_en, id) where archived_at is null;
alter table public.exercises enable row level security;
revoke all on public.exercises from public, anon, authenticated;
grant select on public.exercises to authenticated;
create policy "Read permitted exercises" on public.exercises for select to authenticated using (
  (select private.account_active()) and (owner_id is null or owner_id = (select auth.uid()))
);

insert into public.exercises (owner_id, name_en, name_nl, category, muscle_groups, equipment, fields) values
  (null, 'Bench press', 'Bankdrukken', 'strength', array['chest', 'triceps'], array['barbell', 'bench'], array['reps', 'weight']),
  (null, 'Back squat', 'Squat met halter', 'strength', array['quadriceps', 'glutes'], array['barbell'], array['reps', 'weight']),
  (null, 'Deadlift', 'Deadlift', 'strength', array['hamstrings', 'back'], array['barbell'], array['reps', 'weight']),
  (null, 'Overhead press', 'Schouderdrukken', 'strength', array['shoulders'], array['barbell'], array['reps','weight']),
  (null, 'Pull-up', 'Optrekken', 'calisthenics', array['back', 'biceps'], array['pullup-bar'], array['reps']),
  (null, 'Weighted pull-up', 'Optrekken met gewicht', 'calisthenics', array['back', 'biceps'], array['pullup-bar'], array['reps','added_weight']),
  (null, 'Assisted pull-up', 'Geassisteerd optrekken', 'calisthenics', array['back', 'biceps'], array['machine'], array['reps','assistance']),
  (null, 'Push-up', 'Opdrukken', 'calisthenics', array['chest','triceps'], array[]::text[], array['reps']),
  (null, 'Ring dip', 'Dip aan ringen', 'calisthenics', array['chest','triceps'], array['rings'], array['reps']),
  (null, 'Pistol squat', 'Pistol squat', 'calisthenics', array['quadriceps'], array[]::text[], array['left_reps', 'right_reps']),
  (null, 'Tuck planche', 'Tuck planche', 'calisthenics', array['shoulders','core'], array[]::text[], array['hold']),
  (null, 'Front lever hold', 'Front lever vasthouden', 'calisthenics', array['back','core'], array['pullup-bar'], array['hold']),
  (null, 'Running', 'Hardlopen', 'endurance', array['quadriceps'], array[]::text[], array['distance','duration']),
  (null, 'Cycling', 'Fietsen', 'endurance', array['quadriceps'], array['bike'], array['distance','duration']),
  (null, 'Sled push', 'Slee duwen', 'hyrox', array['quadriceps','glutes'], array['sled'], array['weight','distance','duration']),
  (null, 'Wall balls', 'Wall balls', 'hyrox', array['quadriceps','shoulders'], array['ball'], array['reps','weight']),
  (null, 'Farmer’s carry', 'Farmer’s carry', 'hyrox', array['forearms','core'], array['kettlebells'], array['weight','distance','duration']),
  (null, 'Box jump', 'Boxsprong', 'functional', array['quadriceps'], array['box'], array['reps','height']),
  (null, 'Kettlebell swing', 'Kettlebell swing', 'functional', array['hamstrings','glutes'], array['kettlebells'], array['reps','weight']),
  (null, 'Plank', 'Plank', 'functional', array['core'], array[]::text[], array['duration']),
  (null, 'Dumbbell row', 'Dumbbell row', 'strength', array['back','biceps'], array['dumbbells'], array['left_reps','right_reps','left_weight','right_weight']),
  (null, 'Band pull-apart', 'Band uit elkaar trekken', 'mobility', array['shoulders'], array['band'], array['reps','band']),
  (null, 'Deep squat hold', 'Diepe squat vasthouden', 'mobility', array['quadriceps'], array[]::text[], array['hold']);

create function public.save_exercise(p_id uuid, p_data jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  input public.exercises := jsonb_populate_record(null::public.exercises, p_data);
  saved uuid;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for share;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
  if p_id is null then
    insert into public.exercises (owner_id, name_en, name_nl, category, muscle_groups, equipment, instructions, fields, rest_seconds)
    values (case when p_data->>'global' = 'true' and (private.has_role('admin') or private.has_role('trainer')) then null else actor end,
      btrim(input.name_en), nullif(btrim(input.name_nl), ''), btrim(input.category), coalesce(input.muscle_groups, '{}'),
      coalesce(input.equipment, '{}'), nullif(btrim(input.instructions), ''), input.fields, input.rest_seconds)
    returning id into saved;
  else
    update public.exercises set name_en = btrim(input.name_en), name_nl = nullif(btrim(input.name_nl), ''),
      category = btrim(input.category), muscle_groups = coalesce(input.muscle_groups, '{}'),
      equipment = coalesce(input.equipment, '{}'), instructions = nullif(btrim(input.instructions), ''),
      fields = input.fields, rest_seconds = input.rest_seconds, archived_at = case when p_data->>'archive' = 'true' then now() else null end
    where id = p_id and archived_at is null and (
      owner_id = actor or (owner_id is null and (private.has_role('admin') or private.has_role('trainer')))
    ) returning id into saved;
    if not found then raise exception 'Exercise unavailable' using errcode = '42501'; end if;
  end if;
  return saved;
end;
$$;

create function private.measurements_valid(p_fields text[], p_values jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p_values) is distinct from 'object' then false else
    not exists (select 1 from jsonb_each(p_values) m(key, value)
      where (not m.key = any(p_fields) and m.key not in ('rpe','rir')) or
        case when m.key in ('band','tempo') then jsonb_typeof(m.value) <> 'string' or char_length(m.value #>> '{}') not between 1 and 40
        when jsonb_typeof(m.value) <> 'number' then true
        when m.key = 'rpe' then m.value::numeric not between 0 and 10
        else m.value::numeric not between 0 and 1000000 end)
  end;
$$;
revoke execute on function private.measurements_valid(text[], jsonb) from public, anon, authenticated;

create table public.training_programs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  description text check (char_length(description) <= 1000),
  templates jsonb not null check (jsonb_typeof(templates) = 'array' and jsonb_array_length(templates) between 1 and 24),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index program_owner_idx on public.training_programs (owner_id, name, id);
alter table public.training_programs enable row level security;
revoke all on public.training_programs from public, anon, authenticated;
grant select, delete on public.training_programs to authenticated;
create policy "Read own training programs" on public.training_programs for select to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()));
create policy "Delete own training programs" on public.training_programs for delete to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()));

create function public.save_program(p_id uuid, p_name text, p_description text, p_templates jsonb, p_archive boolean default false)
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
      select * into f from public.exercises where id = (exercise->>'exercise_id')::uuid and archived_at is null and (owner_id = actor or owner_id is null);
      if not found or coalesce(exercise->>'id', '') !~ '^[0-9a-f-]{36}$' or
         jsonb_typeof(exercise->'sets') is distinct from 'array' or jsonb_array_length(exercise->'sets') not between 1 and 20 or
         coalesce(char_length(exercise->>'notes'), 0) > 500 or coalesce((exercise->>'rest_seconds')::integer, 0) not between 0 and 900 then
        raise exception 'Invalid template exercise' using errcode = '22023';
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

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  program_id uuid references public.training_programs(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  workout_day date not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'active' check (status in ('active', 'completed')),
  prescription jsonb not null default '[]' check (jsonb_typeof(prescription) = 'array'),
  actual jsonb not null default '[]' check (jsonb_typeof(actual) = 'array'),
  notes text check (char_length(notes) <= 1000),
  revision integer not null default 1,
  updated_at timestamptz not null default now()
);
create index workouts_owner_day_idx on public.workouts (owner_id, workout_day desc, started_at desc);
alter table public.workouts enable row level security;
revoke all on public.workouts from public, anon, authenticated;
grant select, delete on public.workouts to authenticated;
create policy "Read own workouts" on public.workouts for select to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()));
create policy "Delete own workouts" on public.workouts for delete to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()));

create function public.start_workout(p_title text, p_program uuid default null, p_template text default null, p_source uuid default null)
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
      'id', x.value->>'id', 'exercise_id', f.id, 'name_en', f.name_en, 'name_nl', f.name_nl, 'fields', f.fields,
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
      select jsonb_agg(x.value || jsonb_build_object(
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

create function public.save_workout(p_id uuid, p_revision integer, p_day date, p_title text, p_notes text, p_actual jsonb, p_finish boolean, p_subject uuid default null)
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
      existing := jsonb_build_object('id', exercise->>'id', 'exercise_id', f.id, 'name_en', f.name_en, 'name_nl', f.name_nl, 'fields', f.fields, 'rest_seconds', f.rest_seconds);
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

revoke execute on function public.save_exercise(uuid, jsonb), public.save_program(uuid, text, text, jsonb, boolean),
  public.start_workout(text, uuid, text, uuid), public.save_workout(uuid, integer, date, text, text, jsonb, boolean, uuid)
  from public, anon, authenticated;
grant execute on function public.save_exercise(uuid, jsonb), public.save_program(uuid, text, text, jsonb, boolean),
  public.start_workout(text, uuid, text, uuid), public.save_workout(uuid, integer, date, text, text, jsonb, boolean, uuid)
  to authenticated;
