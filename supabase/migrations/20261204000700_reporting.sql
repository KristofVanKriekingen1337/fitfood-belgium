create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  measured_on date not null,
  metric text not null check (metric in ('bodyweight','body_fat','height','neck','shoulder','chest','waist','hip',
    'left_arm','right_arm','left_forearm','right_forearm','left_thigh','right_thigh','left_calf','right_calf')),
  quantity numeric(9,3) not null check (quantity > 0 and quantity <= case when metric = 'body_fat' then 100 else 1500 end),
  created_at timestamptz not null default now()
);
create index body_measurements_owner_date_idx on public.body_measurements (owner_id, metric, measured_on desc, created_at desc);
alter table public.body_measurements enable row level security;
revoke all on public.body_measurements from public, anon, authenticated;
grant select, delete, insert (measured_on, metric, quantity), update (measured_on, metric, quantity)
  on public.body_measurements to authenticated;
create policy "Manage own body measurements" on public.body_measurements for all to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()))
  with check ((select private.account_active()) and owner_id = (select auth.uid()));
create policy "Accepted trainers read trainee measurements" on public.body_measurements for select to authenticated
  using (private.coaching_access(owner_id));

create function public.nutrition_daily(p_subject uuid, p_from date, p_to date, p_metric text)
returns table (day date, actual numeric, target numeric, partial boolean)
language sql stable security invoker set search_path = '' as $$
  with authorized as (
    select p_subject as subject
    where ((p_subject = (select auth.uid()) and private.account_active()) or private.coaching_access(p_subject))
      and p_to - p_from between 0 and 729
      and p_metric in ('kcal','protein','carbs','fat','saturated','unsaturated','water')
  ), diary as (
    select e.logged_on as on_day, sum((e.values_per_unit->>p_metric)::numeric * e.quantity) as actual,
      bool_or(e.values_per_unit->>p_metric is null) as partial
    from public.diary_entries e join authorized a on a.subject = e.owner_id
    where e.status = 'consumed' and e.logged_on between p_from and p_to and p_metric <> 'water'
    group by e.logged_on
  ), water as (
    select w.logged_on as on_day, sum(w.millilitres) as actual
    from public.water_entries w join authorized a on a.subject = w.owner_id
    where w.logged_on between p_from and p_to and p_metric = 'water'
    group by w.logged_on
  )
  select d.day::date, coalesce(diary.actual, water.actual), (effective.targets->>p_metric)::numeric, coalesce(diary.partial, false)
  from authorized a
  cross join generate_series(p_from::timestamp, p_to::timestamp, '1 day'::interval) d(day)
  left join diary on diary.on_day = d.day::date
  left join water on water.on_day = d.day::date
  left join lateral (
    select t.targets from public.nutrition_targets t where t.owner_id = a.subject and t.effective_on <= d.day::date
    order by t.effective_on desc, t.revision desc limit 1
  ) effective on true
  order by d.day;
$$;

create function public.training_daily(p_subject uuid, p_from date, p_to date, p_exercise uuid, p_metric text)
returns table (day date, actual numeric, target numeric, best_set numeric, completed_sets bigint)
language sql stable security invoker set search_path = '' as $$
  with sessions as (
    select w.* from public.workouts w
    where w.owner_id = p_subject and w.status = 'completed' and w.workout_day between p_from and p_to
      and p_to - p_from between 0 and 729 and p_metric not in ('band','tempo')
  ), actual_daily as (
    select w.workout_day as on_day, sum((s.value->'actual'->>p_metric)::numeric) as total, count(*) as sets,
      case when p_metric = 'assistance' then min((s.value->'actual'->>p_metric)::numeric) else max((s.value->'actual'->>p_metric)::numeric) end as best
    from sessions w, lateral jsonb_array_elements(w.actual) x, lateral jsonb_array_elements(x.value->'sets') s
    where (x.value->>'exercise_id')::uuid = p_exercise and s.value->>'status' = 'completed'
      and jsonb_typeof(s.value->'actual'->p_metric) = 'number'
    group by w.workout_day
  ), prescribed_daily as (
    select w.workout_day as on_day, sum((s.value->>p_metric)::numeric) as total
    from sessions w, lateral jsonb_array_elements(w.prescription) x, lateral jsonb_array_elements(x.value->'sets') s
    where (x.value->>'exercise_id')::uuid = p_exercise and jsonb_typeof(s.value->p_metric) = 'number'
    group by w.workout_day
  )
  select coalesce(p.on_day, a.on_day),
    case when p_metric in ('reps','left_reps','right_reps','distance','duration','hold') then a.total else a.best end,
    case when p_metric in ('reps','left_reps','right_reps','distance','duration','hold') then p.total else null end,
    a.best, coalesce(a.sets, 0)
  from actual_daily a full join prescribed_daily p on p.on_day = a.on_day
  order by 1;
$$;

create function public.personal_best(p_subject uuid, p_exercise uuid, p_metric text)
returns table (day date, value numeric, workout_id uuid, exercise_index integer, set_index integer)
language sql stable security invoker set search_path = '' as $$
  select w.workout_day, (s.value->'actual'->>p_metric)::numeric, w.id, e.ordinality::integer, s.ordinality::integer
  from public.workouts w,
    lateral jsonb_array_elements(w.actual) with ordinality e,
    lateral jsonb_array_elements(e.value->'sets') with ordinality s
  where w.owner_id = p_subject and w.status = 'completed' and (e.value->>'exercise_id')::uuid = p_exercise
    and s.value->>'status' = 'completed' and p_metric not in ('band','tempo','rpe','rir','bodyweight')
    and jsonb_typeof(s.value->'actual'->p_metric) = 'number'
  order by case when p_metric = 'assistance' then (s.value->'actual'->>p_metric)::numeric end asc nulls last,
    case when p_metric <> 'assistance' then (s.value->'actual'->>p_metric)::numeric end desc nulls last,
    w.workout_day, w.started_at, e.ordinality, s.ordinality, w.id
  limit 1;
$$;

revoke execute on function public.nutrition_daily(uuid, date, date, text), public.training_daily(uuid, date, date, uuid, text),
  public.personal_best(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.nutrition_daily(uuid, date, date, text), public.training_daily(uuid, date, date, uuid, text),
  public.personal_best(uuid, uuid, text) to authenticated;
