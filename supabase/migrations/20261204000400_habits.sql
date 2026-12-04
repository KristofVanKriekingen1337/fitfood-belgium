create table public.habit_templates (
  id text primary key,
  name_en text not null,
  name_nl text not null,
  category text check (category in ('supplements', 'nutrition', 'hydration', 'recovery', 'lifestyle'))
);
insert into public.habit_templates values
  ('creatine', 'Creatine taken', 'Creatine ingenomen', 'supplements'),
  ('vitamins', 'Vitamins taken', 'Vitamines ingenomen', 'supplements'),
  ('fruit', 'Fruit eaten', 'Fruit gegeten', 'nutrition'),
  ('vegetables', 'Vegetables eaten', 'Groenten gegeten', 'nutrition'),
  ('water-1l', 'Drink 1 L of water', '1 l water drinken', 'hydration'),
  ('water-2l', 'Drink 2 L of water', '2 l water drinken', 'hydration'),
  ('stretch', 'Stretching completed', 'Stretching afgerond', 'recovery'),
  ('walk', 'Walk completed', 'Gewandeld', 'lifestyle');
alter table public.habit_templates enable row level security;
revoke all on public.habit_templates from public, anon, authenticated;
grant select on public.habit_templates to authenticated;
create policy "Read habit suggestions" on public.habit_templates for select to authenticated
  using ((select private.account_active()));

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  category text check (char_length(category) <= 60),
  position integer not null check (position >= 0),
  created_at timestamptz not null default now()
);
create index habits_owner_order_idx on public.habits (owner_id, position, id);
alter table public.habits enable row level security;
revoke all on public.habits from public, anon, authenticated;
grant select, delete on public.habits to authenticated;
create policy "Read own habits" on public.habits for select to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()));
create policy "Delete own habits" on public.habits for delete to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()));

create function public.save_habit(p_id uuid, p_name text, p_category text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  habit_id uuid;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for update;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
  if p_id is null then
    insert into public.habits (owner_id, name, category, position)
      select actor, btrim(p_name), nullif(btrim(p_category), ''), coalesce(max(position) + 1, 0)
      from public.habits where owner_id = actor returning id into habit_id;
  else
    update public.habits set name = btrim(p_name), category = nullif(btrim(p_category), '')
      where id = p_id and owner_id = actor returning id into habit_id;
    if not found then raise exception 'Habit unavailable' using errcode = '42501'; end if;
  end if;
  return habit_id;
end;
$$;

create function public.move_habit(p_id uuid, p_forward boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  selected public.habits;
  adjacent public.habits;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for update;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
  select * into selected from public.habits where id = p_id and owner_id = actor for update;
  if not found then raise exception 'Habit unavailable' using errcode = '42501'; end if;
  select * into adjacent from public.habits
    where owner_id = actor and case when p_forward then position > selected.position else position < selected.position end
    order by case when p_forward then position else -position end limit 1 for update;
  if found then
    update public.habits set position = case when id = p_id then adjacent.position else selected.position end
      where id in (p_id, adjacent.id);
  end if;
end;
$$;

create table public.habit_completions (
  habit_id uuid not null references public.habits(id) on delete cascade,
  completed_on date not null,
  created_at timestamptz not null default now(),
  primary key (habit_id, completed_on)
);
alter table public.habit_completions enable row level security;
revoke all on public.habit_completions from public, anon, authenticated;
grant select, insert (habit_id, completed_on), delete on public.habit_completions to authenticated;
create policy "Manage own checklist dates" on public.habit_completions for all to authenticated
  using (exists (select 1 from public.habits h where h.id = habit_id and h.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.habits h where h.id = habit_id and h.owner_id = (select auth.uid())));

create function public.habit_streaks(p_day date)
returns table (habit_id uuid, current_streak integer, longest_streak integer)
language sql stable security invoker set search_path = '' as $$
  with runs as (
    select c.habit_id, c.completed_on,
      c.completed_on - (row_number() over (partition by c.habit_id order by c.completed_on))::integer as run_id
    from public.habit_completions c join public.habits owned on owned.id = c.habit_id
    where c.completed_on <= p_day and owned.owner_id = (select auth.uid())
  ), streaks as (
    select r.habit_id, max(r.completed_on) as ends_on, count(*)::integer as size from runs r group by r.habit_id, r.run_id
  )
  select h.id, coalesce(max(s.size) filter (where s.ends_on >= p_day - 1), 0), coalesce(max(s.size), 0)
  from public.habits h left join streaks s on s.habit_id = h.id
  where h.owner_id = (select auth.uid())
  group by h.id, h.position order by h.position, h.id limit 250;
$$;

revoke execute on function public.save_habit(uuid, text, text), public.move_habit(uuid, boolean), public.habit_streaks(date)
  from public, anon, authenticated;
grant execute on function public.save_habit(uuid, text, text), public.move_habit(uuid, boolean), public.habit_streaks(date)
  to authenticated;
