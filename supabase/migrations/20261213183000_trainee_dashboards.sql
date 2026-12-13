-- Trainer settings are never exposed via the trainee profile.
create table private.trainer_presets (
 trainer uuid primary key references auth.users on delete cascade,
 settings jsonb not null check(jsonb_typeof(settings)='object' and octet_length(settings::text)<=100000)
);
create table private.trainee_dashboard (
 relationship uuid primary key references public.trainer_relationships on delete cascade,
 config jsonb not null check(jsonb_typeof(config)='object' and jsonb_array_length(config->'slots')=3 and octet_length(config::text)<=8000)
);
alter table private.trainer_presets enable row level security;
alter table private.trainee_dashboard enable row level security;
revoke all on private.trainer_presets,private.trainee_dashboard from public,anon,authenticated;

alter table public.private_coaching_notes add column edited_at timestamptz;
create function private.note_edit_time() returns trigger language plpgsql set search_path='' as $$
begin new.edited_at:=now(); return new; end $$;
revoke all on function private.note_edit_time() from public,anon,authenticated;
create trigger stamp_note before update of body on public.private_coaching_notes for each row execute function private.note_edit_time();

alter table public.goals add column assigned_by uuid references auth.users on delete set null;
alter table public.habits add column assigned_by uuid references auth.users on delete set null;
create index goal_coach on public.goals(assigned_by);
create index habit_coach on public.habits(assigned_by);
create index dashboard_sessions on public.workouts(owner_id,workout_day) where status='completed';

create function private.valid_dashboard(c jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare s jsonb;
begin
 if c is null or jsonb_typeof(c) is distinct from 'object' or octet_length(c::text)>8000
   or jsonb_typeof(c->'slots') is distinct from 'array' or jsonb_array_length(c->'slots')<>3
   or coalesce(c->>'period','') not in ('7','14','30','90','all','custom') then return false; end if;
 if c->>'period'='custom' and (coalesce(c->>'from','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  or coalesce(c->>'to','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (c->>'from')::date > (c->>'to')::date) then return false; end if;
 perform nullif(c->>'primary','')::uuid;
 for s in select value from jsonb_array_elements(c->'slots') loop
  if jsonb_typeof(s->'key') is distinct from 'string' or jsonb_typeof(s->'calc') is distinct from 'string'
   or (s?'label' and jsonb_typeof(s->'label')<>'string') or (s?'field' and jsonb_typeof(s->'field')<>'string')
   or (s?'allowed' and jsonb_typeof(s->'allowed')<>'array') then return false; end if;
  perform nullif(s->>'ref','')::uuid;
 end loop;
 return true;
exception when data_exception then return false;
end $$;
revoke all on function private.valid_dashboard(jsonb) from public,anon,authenticated;

create function public.dashboard_presets(p_settings jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if not private.has_role('trainer') then raise exception 'Trainer required' using errcode='42501'; end if;
 if p_settings is not null then
  if jsonb_typeof(p_settings->'items') is distinct from 'array' or jsonb_array_length(p_settings->'items')>60 or
   exists(select from jsonb_array_elements(p_settings->'items') p where not private.valid_dashboard(p->'config')
    or jsonb_typeof(p->'id') is distinct from 'string' or jsonb_typeof(p->'name') is distinct from 'string') then
   raise exception 'Invalid presets' using errcode='22023'; end if;
  insert into private.trainer_presets values(actor,p_settings) on conflict(trainer) do update set settings=excluded.settings;
 end if;
 return (select settings from private.trainer_presets where trainer=actor);
end $$;

create function private.dashboard_subject(rel uuid) returns uuid language plpgsql set search_path='' as $$
declare subject uuid;
begin
 select trainee_id into subject from public.trainer_relationships where id=rel and trainer_id=auth.uid() and status='accepted' for share;
 if not found or not private.coaching_access(subject,rel) then raise exception 'Inactive relationship' using errcode='42501'; end if;
 return subject;
end $$;
revoke all on function private.dashboard_subject(uuid) from public,anon,authenticated;

create function public.dashboard_preferences(p_relation uuid,p_config jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform private.dashboard_subject(p_relation);
 if not private.valid_dashboard(p_config) then raise exception 'Invalid dashboard' using errcode='22023'; end if;
 insert into private.trainee_dashboard values(p_relation,p_config) on conflict(relationship) do update set config=excluded.config;
end $$;

-- Snapshot the current default on acceptance. Changing a preset cannot change an override.
create function private.initial_dashboard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.trainee_dashboard
 select new.id,item->'config' from private.trainer_presets p, lateral jsonb_array_elements(p.settings->'items') item
 where trainer=new.trainer_id and item->>'id'=p.settings->>'preferred' and jsonb_typeof(item->'config'->'slots')='array'
 and case when jsonb_typeof(item->'config'->'slots')='array' then jsonb_array_length(item->'config'->'slots')=3 else false end
 and octet_length((item->'config')::text)<=8000 limit 1 on conflict do nothing;
 return new;
end $$;
revoke all on function private.initial_dashboard() from public,anon,authenticated;
create trigger snapshot_dashboard after insert or update of status on public.trainer_relationships
 for each row when(new.status='accepted') execute function private.initial_dashboard();

create function private.dashboard_goal(g public.goals) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',g.id,'name',g.name,'target',g.target,'deadline',g.deadline,'outcome',g.outcome,
 'current',case when g.kind='manual' then g.manual_progress when g.kind='workouts' then
 (select nullif(count(*),0) from public.workouts w join public.profiles p on p.user_id=w.owner_id
 where w.owner_id=g.owner_id and w.status='completed' and w.workout_day >= (g.created_at at time zone p.timezone)::date
 and (g.deadline is null or w.workout_day<=g.deadline)) end)
$$;
revoke all on function private.dashboard_goal(public.goals) from public,anon,authenticated;

create function private.dashboard_metric(subject uuid, slot jsonb, first_day date,last_day date)
returns numeric language plpgsql stable set search_path='' as $$
declare
 k text:=slot->>'key'; calc text:=slot->>'calc'; field text:=slot->>'field';
 ref uuid:=nullif(slot->>'ref','')::uuid; vals numeric[]; n int; answer numeric;
begin
 if k in ('workouts','frequency','adherence','minutes') then
  select case k when 'workouts' then count(*) filter(where status='completed')
   when 'frequency' then count(*) filter(where status='completed')*7.0/(last_day-first_day+1)
   when 'adherence' then 100.0*count(*) filter(where status='completed')/nullif(count(*),0) end,
   array_agg(extract(epoch from finished_at-started_at)/60 order by workout_day,started_at,id)
    filter(where status='completed' and finished_at>=started_at)
  into answer,vals from public.workouts where owner_id=subject and workout_day between first_day and last_day
  having count(*)>0;
  if k<>'minutes' then return answer; end if;
 elsif k in ('exercise','volume') then
  if k='volume' then calc:='total'; end if;
  if k='exercise' and not exists(select from public.exercises e where e.id=ref and (owner_id is null or owner_id=subject)
    and field=any(e.fields) and field in ('weight','added_weight','assistance','hold','duration','distance','reps','left_reps','right_reps','left_weight','right_weight')) then return null; end if;
  select array_agg(v order by workout_day,started_at,w.id,x.i,s.i) filter(where v is not null)
   into vals from public.workouts w, lateral jsonb_array_elements(w.actual) with ordinality x(item,i),
   lateral jsonb_array_elements(x.item->'sets') with ordinality s(item,i),
   lateral (select case when k='volume' then (s.item->'actual'->>'reps')::numeric *
    coalesce(s.item->'actual'->>'weight',s.item->'actual'->>'added_weight')::numeric
    else (s.item->'actual'->>field)::numeric end v) a
   where owner_id=subject and status='completed' and workout_day between first_day and last_day
    and s.item->>'status'='completed' and (k='volume' or x.item->>'exercise_id'=ref::text);
 elsif k in ('kcal','fat','saturated','unsaturated','carbs','protein','water','nutritionRate','logging') then
  if k='logging' then
   return (select 100.0*nullif(count(distinct logged_on),0)/(last_day-first_day+1) from public.diary_entries
    where owner_id=subject and status='consumed' and logged_on between first_day and last_day);
  end if;
  if k='nutritionRate' then k:='kcal'; calc:='percent'; end if;
  with daily as (
   select logged_on d,sum((values_per_unit->>k)::numeric*quantity) v from public.diary_entries
   where owner_id=subject and k<>'water' and logged_on between first_day and last_day and status='consumed'
   group by logged_on having bool_and(values_per_unit->>k is not null)
   union all select logged_on,sum(millilitres) from public.water_entries
   where owner_id=subject and k='water' and logged_on between first_day and last_day group by logged_on
  )
  select array_agg(case when calc='percent' then 100*v/nullif((select (targets->>k)::numeric from public.nutrition_targets
   where owner_id=subject and effective_on<=d order by effective_on desc,revision desc limit 1),0) else v end order by d)
   into vals from daily;
 elsif k in ('habit','habits','streak','longest') then
  with eligible as (select h.id,greatest(first_day,(h.created_at at time zone p.timezone)::date) d
   from public.habits h join public.profiles p on p.user_id=h.owner_id
   where h.owner_id=subject and (k='habits' or h.id=ref) and (h.created_at at time zone p.timezone)::date<=last_day),
  runs as (select habit_id,completed_on,completed_on-row_number() over(partition by habit_id order by completed_on)::int grp
   from eligible join public.habit_completions on habit_id=id where completed_on between d and last_day),
  lengths as (select count(*) len,max(completed_on) latest from runs group by habit_id,grp)
  select case when k='longest' then max(len) when k='streak' then coalesce(max(len) filter(where latest>=last_day-1),0)
   else sum(len)*100.0/(select sum(last_day-d+1) from eligible) end into answer from lengths having count(*)>0;
  return answer;
 elsif k='goal' then
  return (select 100*(private.dashboard_goal(g)->>'current')::numeric/g.target from public.goals g where owner_id=subject and id=ref);
 elsif k in ('completed','active') then
  return (select count(*) filter(where case when k='completed' then outcome='completed' else not archived end)
   from public.goals where owner_id=subject having count(*)>0);
 else
  select array_agg(quantity order by measured_on,created_at,id) into vals from public.body_measurements
   where owner_id=subject and metric=k and measured_on between first_day and last_day;
 end if;
 n:=cardinality(vals);
 return case calc when 'latest' then vals[n] when 'change' then case when n>1 then vals[n]-vals[1] end
  when 'total' then (select sum(v) from unnest(vals) v)
  when 'best' then (select case field when 'assistance' then min(v) else max(v) end from unnest(vals) v)
  else (select avg(v) from unnest(vals) v) end;
end $$;
revoke all on function private.dashboard_metric(uuid,jsonb,date,date) from public,anon,authenticated;

create function public.trainee_cards(p_ids uuid[],p_preview jsonb default null)
returns table(relationship uuid,subject uuid,config jsonb,metrics jsonb,goal jsonb)
language plpgsql stable security definer set search_path='' as $$
declare r record; start_day date; end_day date; slot jsonb; span text;
begin
 for r in select t.id,t.trainee_id,(now() at time zone p.timezone)::date today,(p.created_at at time zone p.timezone)::date joined,
    d.config saved from public.trainer_relationships t join public.profiles p on p.user_id=t.trainee_id
    left join private.trainee_dashboard d on d.relationship=t.id
    where t.id=any(p_ids) and t.trainer_id=auth.uid() and private.coaching_access(t.trainee_id,t.id) limit 25 loop
  relationship:=r.id; subject:=r.trainee_id;
  config:=coalesce(p_preview,r.saved,'{"period":"30","slots":[{"key":"workouts","calc":"value"},{"key":"nutritionRate","calc":"percent"},{"key":"bodyweight","calc":"latest"}]}'::jsonb);
  span:=config->>'period';
  end_day:=case when span='custom' then (config->>'to')::date else r.today end;
  start_day:=case when span='custom' then (config->>'from')::date when span='all' then least(r.joined,
    (select min(workout_day) from public.workouts where owner_id=r.trainee_id),
    (select min(measured_on) from public.body_measurements where owner_id=r.trainee_id),
    (select min(logged_on) from public.diary_entries where owner_id=r.trainee_id),
    (select min(logged_on) from public.water_entries where owner_id=r.trainee_id))
    when span in ('7','14','30','90') then end_day-span::int+1 end;
  if start_day is null or end_day is null or start_day>end_day or jsonb_array_length(config->'slots')<>3 then
   raise exception 'Invalid dashboard' using errcode='22023'; end if;
  metrics:='[]';
  for slot in select value from jsonb_array_elements(config->'slots') loop
   metrics:=metrics||jsonb_build_array(private.dashboard_metric(r.trainee_id,slot,start_day,end_day));
  end loop;
  select private.dashboard_goal(g) into goal from public.goals g where g.owner_id=r.trainee_id and g.id=nullif(config->>'primary','')::uuid;
  return next;
 end loop;
end $$;

create function public.dashboard_items(p_relation uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare subject uuid;
begin
 select trainee_id into subject from public.trainer_relationships where id=p_relation and trainer_id=auth.uid();
 if not found or not private.coaching_access(subject,p_relation) then raise exception 'Inactive relationship' using errcode='42501'; end if;
 return jsonb_build_object('goals',coalesce((select jsonb_agg(private.dashboard_goal(g)||jsonb_build_object('description',g.description,
 'mine',g.assigned_by=auth.uid(),'kind',g.kind,'archived',g.archived) order by archived,created_at desc) from public.goals g where owner_id=subject),'[]'),
 'habits',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'mine',assigned_by=auth.uid(),'category',category) order by position) from public.habits
 where owner_id=subject),'[]'));
end $$;

-- One prescription validator for both program editors.
create function private.validate_program(actor uuid,p_templates jsonb) returns void language plpgsql set search_path='' as $$
declare template jsonb; exercise jsonb; f public.exercises;
begin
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
end $$;
revoke all on function private.validate_program(uuid,jsonb) from public,anon,authenticated;
create or replace function public.save_program(p_id uuid, p_name text, p_description text, p_templates jsonb, p_archive boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  saved uuid;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for share;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
  if p_archive and p_id is not null then
    update public.training_programs set archived_at = now(), updated_at = now() where owner_id = actor and id = p_id returning id into saved;
    if not found then raise exception 'Program unavailable' using errcode = '42501'; end if;
    return saved;
  end if;
  perform private.validate_program(actor,p_templates);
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

create table private.assignment_requests(
 trainer uuid not null references auth.users on delete cascade, request uuid not null, relation uuid not null references public.trainer_relationships on delete cascade,
 kind text not null, digest bytea not null, resource uuid, primary key(trainer,request)
);
create index assignment_relation on private.assignment_requests(relation);
alter table private.assignment_requests enable row level security;
revoke all on private.assignment_requests from public,anon,authenticated;
create function public.manage_assignment(p_relation uuid,p_kind text,p_data jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 subject uuid:=private.dashboard_subject(p_relation);
 actor uuid:=auth.uid();
 item uuid:=(p_data->>'id')::uuid;
 title text:=btrim(p_data->>'name');
 saved uuid;
 request_id uuid:=(p_data->>'request')::uuid;
begin
 perform private.lock_fitness_subject(subject);
 if not private.coaching_access(subject,p_relation) then raise exception 'Access withdrawn' using errcode='42501'; end if;
 if item is null and request_id is not null and p_kind in ('goal','habit') then
  insert into private.assignment_requests(trainer,request,relation,kind,digest)
   values(actor,request_id,p_relation,p_kind,sha256(convert_to(p_data::text,'UTF8'))) on conflict do nothing;
  if not found then
   select resource into saved from private.assignment_requests where trainer=actor and request=request_id and relation=p_relation
    and kind=p_kind and digest=sha256(convert_to(p_data::text,'UTF8'));
   if saved is null then raise exception 'Conflicting retry' using errcode='22023'; end if;
   return saved;
  end if;
 end if;
 if p_kind='habit' then
  if item is null then
   insert into public.habits(owner_id,assigned_by,name,category,position)
   select subject,actor,title,nullif(p_data->>'category',''),coalesce(max(position)+1,0) from public.habits where owner_id=subject returning id into saved;
  else
   update public.habits set name=title,category=nullif(p_data->>'category','') where id=item and owner_id=subject and assigned_by=actor returning id into saved;
  end if;
 elsif p_kind='release' then
  -- Transfer the habit to its owner without deleting their completion history.
  update public.habits set assigned_by=null where id=item and owner_id=subject and assigned_by=actor returning id into saved;
 elsif p_kind='goal' then
  if item is null then
   insert into public.goals(owner_id,assigned_by,name,description,kind,deadline,target,manual_progress)
   values(subject,actor,title,p_data->>'description',p_data->>'kind',(p_data->>'deadline')::date,(p_data->>'target')::numeric,(p_data->>'current')::numeric) returning id into saved;
  else
   update public.goals set name=title,description=p_data->>'description',deadline=(p_data->>'deadline')::date,
   target=(p_data->>'target')::numeric,manual_progress=(p_data->>'current')::numeric
    where id=item and owner_id=subject and assigned_by=actor and not archived returning id into saved;
  end if;
 elsif p_kind='removeProgram' then
  update public.training_programs set archived_at=now(),updated_at=now() where id=item and owner_id=subject and assigned_by=actor and archived_at is null returning id into saved;
 elsif p_kind='program' then
  perform private.validate_program(subject,p_data->'templates');
  update public.training_programs set name=title,description=p_data->>'description',templates=p_data->'templates',updated_at=now()
    where id=item and owner_id=subject and assigned_by=actor and archived_at is null returning id into saved;
 end if;
 if saved is null then raise exception 'Assignment unavailable' using errcode='42501'; end if;
 if item is null and request_id is not null then
  update private.assignment_requests set resource=saved where trainer=actor and request=request_id;
 end if;
 insert into private.audit_logs(actor_id,subject_id,action,resource_id) values(actor,subject,'trainer_'||p_kind,saved);
 return saved;
end $$;

create function public.trainee_history(p_filter text,p_search text,p_offset int) returns table(id uuid,display_name text,username text,status text)
language sql stable security definer set search_path='' as $$
 select r.id,p.display_name,p.username,r.status from public.trainer_relationships r join public.profiles p on p.user_id=r.trainee_id
 where r.trainer_id=auth.uid() and private.has_role('trainer') and
 ((p_filter='pending' and r.status='pending') or (p_filter='archived' and r.status not in ('accepted','pending')))
 and strpos(lower(p.display_name||' '||p.username),lower(left(ltrim(trim(p_search),'@'),100)))>0
 order by r.updated_at desc,r.id limit 26 offset greatest(0,p_offset)
$$;

revoke all on function public.dashboard_presets(jsonb),public.dashboard_preferences(uuid,jsonb),public.trainee_cards(uuid[],jsonb),
 public.dashboard_items(uuid),public.manage_assignment(uuid,text,jsonb),public.trainee_history(text,text,int) from public,anon,authenticated;
grant execute on function public.dashboard_presets(jsonb),public.dashboard_preferences(uuid,jsonb),public.trainee_cards(uuid[],jsonb),
 public.dashboard_items(uuid),public.manage_assignment(uuid,text,jsonb),public.trainee_history(text,text,int) to authenticated;
