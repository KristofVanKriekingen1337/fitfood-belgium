create table public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  description text check (char_length(description) <= 500),
  deadline date,
  kind text not null check (kind in ('manual', 'workouts')),
  category text check (char_length(category) <= 60),
  target numeric(9,3) not null check (target > 0),
  manual_progress numeric(9,3) not null default 0 check (manual_progress >= 0),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index goals_owner_created_idx on public.goals (owner_id, archived, created_at desc);
alter table public.goals enable row level security;
revoke all on public.goals from public, anon, authenticated;
grant select, delete, insert (name, description, deadline, kind, category, target, manual_progress),
  update (name, description, deadline, kind, category, target, manual_progress, archived) on public.goals to authenticated;
create policy "Manage own goals" on public.goals for all to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()))
  with check ((select private.account_active()) and owner_id = (select auth.uid()));
create policy "Accepted trainers read trainee goals" on public.goals for select to authenticated
  using (private.coaching_access(owner_id));

create function public.completed_workouts(p_subject uuid) returns bigint
language sql stable security invoker set search_path = '' as $$
  select count(*) from public.workouts where owner_id = p_subject and status = 'completed'
    and exists (select 1 from jsonb_array_elements(actual) x, jsonb_array_elements(x.value->'sets') s where s.value->>'status' = 'completed');
$$;
revoke execute on function public.completed_workouts(uuid) from public, anon, authenticated;
grant execute on function public.completed_workouts(uuid) to authenticated;

create table public.gamification_preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  enabled boolean not null default false
);
alter table public.gamification_preferences enable row level security;
revoke all on public.gamification_preferences from public, anon, authenticated;
grant select, insert (enabled), update (enabled) on public.gamification_preferences to authenticated;
create policy "Manage own gamification preference" on public.gamification_preferences for all to authenticated
  using ((select private.account_active()) and user_id = (select auth.uid()))
  with check ((select private.account_active()) and user_id = (select auth.uid()));

create table private.achievement_definitions (
  id text primary key,
  rule text not null check (rule in ('workouts','meals','programs','habit_days')),
  threshold integer not null check (threshold > 0),
  points integer not null check (points between 0 and 1000),
  enabled boolean not null default true
);
insert into private.achievement_definitions values
  ('first_workout','workouts',1,25,true), ('ten_workouts','workouts',10,75,true),
  ('hundred_workouts','workouts',100,200,true), ('first_meal','meals',1,25,true),
  ('first_program','programs',1,25,true), ('ten_habit_days','habit_days',10,50,true);
create table private.earned_achievements (
  owner_id uuid not null references auth.users(id) on delete cascade,
  achievement_id text not null references private.achievement_definitions(id),
  awarded_at timestamptz not null default now(),
  awarded_xp integer not null check (awarded_xp >= 0),
  primary key (owner_id, achievement_id)
);
alter table private.achievement_definitions enable row level security;
alter table private.earned_achievements enable row level security;
revoke all on private.achievement_definitions, private.earned_achievements from public, anon, authenticated;

create function public.gamification_enabled() returns boolean language sql stable security invoker set search_path = '' as $$
  select coalesce((select p.enabled from public.gamification_preferences p where p.user_id = (select auth.uid())), false);
$$;

create function public.set_gamification(p_enabled boolean) returns void
language sql security invoker set search_path = '' as $$
  insert into public.gamification_preferences (enabled) values (p_enabled)
    on conflict (user_id) do update set enabled = excluded.enabled;
$$;

create function public.my_achievements()
returns table (id text, progress bigint, threshold integer, points integer, unlocked boolean, earned_xp integer)
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  workout_count bigint;
  meal_count bigint;
  program_count bigint;
  habit_day_count bigint;
  facts jsonb;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for update;
  if not found or not public.gamification_enabled() then return; end if;
  select public.completed_workouts(actor) into workout_count;
  select count(*) into meal_count from public.meals where owner_id = actor;
  select count(*) into program_count from public.training_programs where owner_id = actor;
  select count(distinct c.completed_on) into habit_day_count
    from public.habit_completions c join public.habits h on h.id = c.habit_id where h.owner_id = actor;
  facts := jsonb_build_object('workouts',workout_count,'meals',meal_count,'programs',program_count,'habit_days',habit_day_count);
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
revoke execute on function public.gamification_enabled(), public.set_gamification(boolean), public.my_achievements() from public, anon, authenticated;
grant execute on function public.gamification_enabled(), public.set_gamification(boolean), public.my_achievements() to authenticated;
