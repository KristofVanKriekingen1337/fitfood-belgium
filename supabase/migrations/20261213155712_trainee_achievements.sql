-- Keep transition evidence private. Older rows have no reliable event time.
create table private.goal_decisions (
  goal_id uuid primary key references public.goals on delete cascade,
  decided_at timestamptz not null default now()
);
create table private.consumed_plans (
  entry_id uuid primary key references public.diary_entries on delete cascade
);
alter table private.goal_decisions enable row level security;
alter table private.consumed_plans enable row level security;
revoke all on private.goal_decisions, private.consumed_plans from public, anon, authenticated;

create function private.track_goal_decision() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.goal_decisions where goal_id = new.id;
  if new.outcome is not null then
    insert into private.goal_decisions(goal_id) values (new.id);
  end if;
  return new;
end;
$$;
create trigger track_goal_decision after update on public.goals
for each row when (old.outcome is distinct from new.outcome)
execute function private.track_goal_decision();

create function private.track_consumed_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'consumed' then
    insert into private.consumed_plans values (new.id);
  else
    delete from private.consumed_plans where entry_id = new.id;
  end if;
  return new;
end;
$$;
create trigger track_consumed_plan after update on public.diary_entries
for each row when (old.status is distinct from new.status)
execute function private.track_consumed_plan();
revoke all on function private.track_goal_decision(), private.track_consumed_plan() from public, anon, authenticated;

alter table private.achievement_definitions drop constraint achievement_definitions_rule_check,
  add constraint achievement_definitions_rule_check check (rule in (
    'programs', 'workouts', 'exercises', 'specialist', 'program_sessions', 'first_bite', 'diary_days', 'meals', 'meal_days', 'foods', 'prep', 'water', 'habit_days', 'streak', 'perfect', 'resume', 'goal', 'completed', 'early', 'long_goal', 'rewarded', 'redemption', 'measurement', 'measure_weeks', 'metrics', 'measure_months', 'weeks', 'returning', 'comeback', 'quarters', 'months', 'activity', 'used_meals', 'national_day', 'workout_weeks', 'year_months', 'april_first', 'mondays', 'sevens', 'new_year', 'restart', 'all_round', 'collection', 'legend'
  )),
  add column secret boolean not null default false;
insert into private.achievement_definitions (id, rule, threshold, points, secret) values
  ('workouts_5', 'workouts', 5, 50, false),
  ('workouts_25', 'workouts', 25, 100, false),
  ('workouts_50', 'workouts', 50, 150, false),
  ('workouts_250', 'workouts', 250, 300, false),
  ('workouts_500', 'workouts', 500, 500, false),
  ('workouts_1000', 'workouts', 1000, 1000, false),
  ('exercises_10', 'exercises', 10, 50, false),
  ('exercises_25', 'exercises', 25, 100, false),
  ('exercises_50', 'exercises', 50, 200, false),
  ('exercises_100', 'exercises', 100, 400, false),
  ('specialist_25', 'specialist', 25, 100, false),
  ('program_sessions_10', 'program_sessions', 10, 100, false),
  ('first_bite_1', 'first_bite', 1, 25, false),
  ('diary_days_7', 'diary_days', 7, 50, false),
  ('diary_days_30', 'diary_days', 30, 100, false),
  ('diary_days_100', 'diary_days', 100, 200, false),
  ('diary_days_365', 'diary_days', 365, 500, false),
  ('meals_5', 'meals', 5, 50, false),
  ('meals_10', 'meals', 10, 100, false),
  ('meals_25', 'meals', 25, 200, false),
  ('meal_days_10', 'meal_days', 10, 75, false),
  ('foods_50', 'foods', 50, 100, false),
  ('foods_100', 'foods', 100, 200, false),
  ('prep_7', 'prep', 7, 75, false),
  ('water_7', 'water', 7, 50, false),
  ('water_30', 'water', 30, 100, false),
  ('water_100', 'water', 100, 200, false),
  ('habit_days_1', 'habit_days', 1, 25, false),
  ('habit_days_100', 'habit_days', 100, 200, false),
  ('streak_3', 'streak', 3, 25, false),
  ('streak_7', 'streak', 7, 50, false),
  ('streak_14', 'streak', 14, 75, false),
  ('streak_30', 'streak', 30, 150, false),
  ('streak_60', 'streak', 60, 200, false),
  ('streak_100', 'streak', 100, 300, false),
  ('streak_365', 'streak', 365, 750, false),
  ('perfect_1', 'perfect', 1, 25, false),
  ('perfect_7', 'perfect', 7, 100, false),
  ('resume_1', 'resume', 1, 50, false),
  ('goal_1', 'goal', 1, 25, false),
  ('completed_1', 'completed', 1, 50, false),
  ('completed_5', 'completed', 5, 75, false),
  ('completed_10', 'completed', 10, 150, false),
  ('completed_25', 'completed', 25, 250, false),
  ('early_1', 'early', 1, 50, false),
  ('long_goal_1', 'long_goal', 1, 150, false),
  ('rewarded_1', 'rewarded', 1, 50, false),
  ('redemption_1', 'redemption', 1, 75, false),
  ('measurement_1', 'measurement', 1, 25, false),
  ('measure_weeks_4', 'measure_weeks', 4, 50, false),
  ('measure_weeks_12', 'measure_weeks', 12, 100, false),
  ('metrics_5', 'metrics', 5, 75, false),
  ('measure_months_6', 'measure_months', 6, 150, false),
  ('measure_months_12', 'measure_months', 12, 300, false),
  ('weeks_3', 'weeks', 3, 50, false),
  ('weeks_6', 'weeks', 6, 100, false),
  ('weeks_12', 'weeks', 12, 150, false),
  ('weeks_26', 'weeks', 26, 300, false),
  ('weeks_52', 'weeks', 52, 500, false),
  ('returning_1', 'returning', 1, 50, false),
  ('comeback_4', 'comeback', 4, 100, false),
  ('quarters_4', 'quarters', 4, 150, false),
  ('months_12', 'months', 12, 250, false),
  ('months_24', 'months', 24, 500, false),
  ('activity_7', 'activity', 7, 25, false),
  ('workouts_12', 'workouts', 12, 50, false),
  ('used_meals_10', 'used_meals', 10, 75, false),
  ('exercises_9', 'exercises', 9, 50, false),
  ('national_day_1', 'national_day', 1, 75, false),
  ('workout_weeks_10', 'workout_weeks', 10, 100, false),
  ('activity_100', 'activity', 100, 200, false),
  ('year_months_12', 'year_months', 12, 500, false),
  ('april_first_1', 'april_first', 1, 75, false),
  ('mondays_7', 'mondays', 7, 75, true),
  ('workouts_42', 'workouts', 42, 100, true),
  ('sevens_7', 'sevens', 7, 75, true),
  ('new_year_1', 'new_year', 1, 75, true),
  ('restart_1', 'restart', 1, 75, true),
  ('all_round_5', 'all_round', 5, 150, true),
  ('collection_25', 'collection', 25, 100, true),
  ('collection_50', 'collection', 50, 250, true),
  ('legend_1', 'legend', 1, 1000, true);

-- Only my_achievements can call this helper. Dates are the member's business dates.
create function private.achievement_facts(actor uuid, zone text, today date) returns jsonb
language sql stable security invoker set search_path = '' as $$
with exercises as (
  select w.id, w.workout_day as day, w.program_id, x->>'exercise_id' as exercise
  from public.workouts w cross join lateral jsonb_array_elements(w.actual) x
  where w.owner_id = actor and w.status = 'completed' and w.workout_day <= today
    and exists (select from jsonb_array_elements(x->'sets') s where s->>'status' = 'completed')
), sessions as (
  select distinct id, day, program_id from exercises
), training as (
  select day, date_trunc('week', day::timestamp)::date as week,
    day - lag(day) over (order by day) > 30 as resumed
  from (select distinct day from sessions) d
), weeks as (
  select week, bool_or(resumed) as resumed,
    week - 7 * (row_number() over (order by week))::int as run
  from training group by week
), runs as (
  select count(*) as length, (max(week) - min(week) filter (where resumed))/7 + 1 as comeback
  from weeks group by run
), diary as (
  select d.logged_on as day, d.food_id, d.meal_id, p.entry_id
  from public.diary_entries d left join private.consumed_plans p on p.entry_id = d.id
  where d.owner_id = actor and d.status = 'consumed' and d.logged_on <= today
), meals as (
  select count(distinct day) as days,
    count(distinct day) filter (where extract(isodow from day) = 1) as mondays
  from diary where meal_id is not null group by meal_id
), water as (
  select distinct logged_on as day from public.water_entries where owner_id = actor and logged_on <= today
), habits as (
  select id, (created_at at time zone zone)::date as started from public.habits where owner_id = actor
), checks as (
  select c.completed_on as day, h.id,
    c.completed_on - (row_number() over by_habit)::int as run,
    c.completed_on - lag(c.completed_on) over by_habit as gap
  from habits h join public.habit_completions c on h.id = c.habit_id
  where c.completed_on <= today
  window by_habit as (partition by h.id order by c.completed_on)
), perfect as (
  select day - (row_number() over (order by day))::int as run
  from (select distinct day from checks) d
  where not exists (select from habits h where h.started <= d.day
    and not exists (select from checks c where c.day = d.day and c.id = h.id))
), measurements as (
  select measured_on as day, metric from public.body_measurements
  where owner_id = actor and measured_on <= today
), goals as (
  select g.outcome, g.reward, g.deadline, (g.created_at at time zone zone)::date as started,
    d.decided_at, (d.decided_at at time zone zone)::date as decided
  from public.goals g left join private.goal_decisions d on d.goal_id = g.id where g.owner_id = actor
), completed as (
  select * from goals where outcome = 'completed'
), events as (
  select day, 'training' as kind from training
  union select day, 'diary' from diary
  union select day, 'habit' from checks
  union select day, 'measurement' from measurements
  union select day, 'water' from water
), activity as (
  select day, day - lag(day) over (order by day) as gap from events group by day
), counts as (
  select (select count(*) from sessions) as workouts,
    (select count(distinct day) from diary) as diary_days,
    (select count(distinct day) from checks) as habit_days
)
select to_jsonb(counts) || jsonb_build_object(
  'programs', (select count(*) from public.training_programs where owner_id = actor),
  'exercises', (select count(distinct exercise) from exercises),
  'specialist', (select count(distinct day) from exercises group by exercise order by 1 desc limit 1),
  'program_sessions', (select count(*) from sessions where program_id is not null group by program_id order by 1 desc limit 1),
  'weeks', (select max(length) from runs),
  'returning', (select count(*) from training where resumed),
  'comeback', (select max(comeback) from runs),
  'quarters', (select count(distinct extract(quarter from day)) from training group by extract(year from day) order by 1 desc limit 1),
  'workout_weeks', (select count(*) from weeks),
  'first_bite', diary_days,
  'meals', (select count(*) from public.meals where owner_id = actor),
  'foods', (select count(distinct food_id) from diary),
  'used_meals', (select count(*) from meals),
  'meal_days', (select max(days) from meals),
  'mondays', (select max(mondays) from meals),
  'prep', (select count(distinct day) from diary where entry_id is not null),
  'water', (select count(*) from water),
  'streak', (select count(*) from checks group by id, run order by 1 desc limit 1),
  'perfect', (select count(*) from perfect group by run order by 1 desc limit 1),
  'resume', (select count(*) from checks where gap > 14),
  'measurement', (select count(*) from measurements),
  'metrics', (select count(distinct metric) from measurements),
  'measure_weeks', (select count(distinct date_trunc('week', day::timestamp)) from measurements),
  'measure_months', (select count(distinct date_trunc('month', day::timestamp)) from measurements)
) || jsonb_build_object(
  'goal', (select count(*) from goals),
  'completed', (select greatest(count(distinct decided), (count(*) > 0)::int) from completed),
  'early', (select count(*) from completed where decided < deadline),
  'long_goal', (select count(*) from completed where decided - started >= 90),
  'rewarded', (select count(*) from completed where reward is not null),
  'redemption', (select count(*) from completed where decided_at > (select min(decided_at) from goals where outcome = 'failed')),
  'activity', (select count(*) from activity),
  'months', (select count(distinct date_trunc('month', day::timestamp)) from activity),
  'year_months', (select count(distinct extract(month from day)) from activity group by extract(year from day) order by 1 desc limit 1),
  'april_first', (select count(*) from activity where extract(month from day) = 4 and extract(day from day) = 1),
  'national_day', (select count(*) from activity where extract(month from day) = 7 and extract(day from day) = 21),
  'sevens', least(workouts, diary_days, habit_days),
  'new_year', (select count(*) from activity where gap = 1 and extract(doy from day) = 1),
  'restart', (select count(*) from activity where gap > 90),
  'all_round', (select count(distinct kind) from (
    select * from events where kind <> 'water'
    union all select started, 'goal' from goals
    union all select decided, 'goal' from completed where decided is not null
  ) e group by date_trunc('week', day::timestamp) order by 1 desc limit 1)
) from counts;
$$;
revoke all on function private.achievement_facts(uuid,text,date) from public, anon, authenticated;

create or replace function public.my_achievements()
returns table (id text, progress bigint, threshold integer, points integer, unlocked boolean, earned_xp integer)
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  zone text;
  facts jsonb;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for update;
  if not found or not public.gamification_enabled() then return; end if;
  select timezone into strict zone from public.profiles where user_id = actor;
  facts := private.achievement_facts(actor, zone, (now() at time zone zone)::date);
  -- Empty streaks and maxima are zero. Collector badges never count themselves.
  select jsonb_object_agg(d.rule, coalesce((facts->>d.rule)::bigint, 0))
    into facts from private.achievement_definitions d;
  select facts || jsonb_build_object(
    'collection', count(*) filter (where (facts->>d.rule)::bigint >= d.threshold),
    'legend', (bool_and((facts->>d.rule)::bigint >= d.threshold) filter (where not d.secret))::int
  ) into facts from private.achievement_definitions d
    where d.enabled and d.rule not in ('collection','legend');
  insert into private.earned_achievements (owner_id, achievement_id, awarded_xp)
    select actor, d.id, d.points from private.achievement_definitions d
    where d.enabled and (facts->>d.rule)::bigint >= d.threshold
    on conflict do nothing;
  delete from private.earned_achievements a using private.achievement_definitions d
    where a.owner_id = actor and a.achievement_id = d.id and (not d.enabled or (facts->>d.rule)::bigint < d.threshold);
  return query select d.id, (facts->>d.rule)::bigint, d.threshold, d.points, a.awarded_at is not null,
    coalesce(a.awarded_xp, 0)
    from private.achievement_definitions d left join private.earned_achievements a on a.achievement_id = d.id and a.owner_id = actor
    where d.enabled order by d.rule, d.threshold;
end;
$$;
revoke execute on function public.my_achievements() from public, anon, authenticated;
grant execute on function public.my_achievements() to authenticated;
