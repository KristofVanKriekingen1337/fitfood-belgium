create function private.nutrients_valid(p_base jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p_base) = 'object'
    and p_base ?& array['kcal','protein','carbs','fat','saturated','unsaturated']
    and not exists (
      select 1 from jsonb_each(p_base) as x(key, value)
      where x.key not in ('kcal','protein','carbs','fat','saturated','unsaturated')
        or case jsonb_typeof(x.value)
          when 'null' then false
          when 'number' then x.value::numeric not between 0 and 1000000
          else true end
    );
$$;
revoke execute on function private.nutrients_valid(jsonb) from public, anon, authenticated;

create function private.food_nutrients(f public.foods) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('kcal', f.kcal, 'protein', f.protein, 'carbs', f.carbs,
    'fat', f.fat, 'saturated', f.saturated, 'unsaturated', f.unsaturated);
$$;
revoke execute on function private.food_nutrients(public.foods) from public, anon, authenticated;

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  description text check (char_length(description) <= 1000),
  portions numeric(8,3) not null check (portions between 0.001 and 10000),
  ingredients jsonb not null check (jsonb_typeof(ingredients) = 'array' and jsonb_array_length(ingredients) between 1 and 50),
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meals_owner_name_idx on public.meals (owner_id, name);
create index meals_shared_name_idx on public.meals (name) where shared;
alter table public.meals enable row level security;
revoke all on public.meals from public, anon, authenticated;
grant select on public.meals to authenticated;
create policy "Read own and shared meals" on public.meals for select to authenticated
  using ((select private.account_active()) and (shared or owner_id = (select auth.uid())));

create function public.save_meal(p_id uuid, p_name text, p_description text, p_portions numeric, p_shared boolean, p_ingredients jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  saved uuid;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for share;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
  if jsonb_typeof(p_ingredients) is distinct from 'array' or jsonb_array_length(p_ingredients) not between 1 and 50
    or exists (
      select 1 from jsonb_to_recordset(p_ingredients) x(food_id uuid, quantity numeric)
      left join public.foods f on f.id = x.food_id and f.archived_at is null
      where f.id is null or x.quantity is null or x.quantity not between 0.001 and 100000
    ) then
    raise exception 'Invalid ingredients' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.meals (owner_id, name, description, portions, shared, ingredients)
    values (actor, btrim(p_name), nullif(btrim(p_description), ''), p_portions, p_shared,
      (select jsonb_agg(jsonb_build_object('food_id', x.value->'food_id', 'quantity', x.value->'quantity') order by x.ordinality)
       from jsonb_array_elements(p_ingredients) with ordinality x(value, ordinality)))
    returning id into saved;
  else
    update public.meals set name = btrim(p_name), description = nullif(btrim(p_description), ''),
      portions = p_portions, shared = p_shared,
      ingredients = (select jsonb_agg(jsonb_build_object('food_id', x.value->'food_id', 'quantity', x.value->'quantity') order by x.ordinality)
       from jsonb_array_elements(p_ingredients) with ordinality x(value, ordinality)),
      updated_at = now()
    where id = p_id and owner_id = actor returning id into saved;
    if not found then raise exception 'Meal unavailable' using errcode = '42501'; end if;
  end if;
  return saved;
end;
$$;

create function public.remove_meal(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from private.account_controls where user_id = (select auth.uid()) and status = 'active' for share;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
  delete from public.meals where id = p_id and owner_id = (select auth.uid());
  if not found then raise exception 'Meal unavailable' using errcode = '42501'; end if;
end;
$$;

create table public.diary_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  logged_on date not null,
  logged_time time not null,
  timezone text not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  notes text check (char_length(notes) <= 500),
  category text check (char_length(category) <= 60),
  status text not null check (status in ('planned', 'consumed')),
  quantity numeric(9,3) not null check (quantity between 0.001 and 100000),
  origin text not null check (origin in ('food', 'meal', 'custom')),
  food_id uuid references public.foods(id) on delete set null,
  meal_id uuid references public.meals(id) on delete set null,
  unit text not null check (char_length(unit) between 1 and 60),
  values_per_unit jsonb not null check (private.nutrients_valid(values_per_unit)),
  components jsonb not null default '[]' check (jsonb_typeof(components) = 'array'),
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index diary_entries_owner_day_idx on public.diary_entries (owner_id, logged_on, logged_time, id);
alter table public.diary_entries enable row level security;
revoke all on public.diary_entries from public, anon, authenticated;
grant select, delete on public.diary_entries to authenticated;
create policy "Read own diary" on public.diary_entries for select to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()));
create policy "Delete own diary entries" on public.diary_entries for delete to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()));

create function public.save_diary_entry(p_id uuid, p_entry jsonb, p_refresh boolean default false, p_subject uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  subject uuid := coalesce(p_subject, actor);
  previous public.diary_entries;
  details public.diary_entries := jsonb_populate_record(null::public.diary_entries, p_entry);
  f public.foods;
  meal public.meals;
  factor numeric;
  saved uuid;
  zone text;
begin
  perform private.lock_fitness_subject(subject);
  select timezone into zone from public.profiles where user_id = subject;
  if details.status = 'consumed' and details.logged_on > (now() at time zone zone)::date then
    raise exception 'Future entries must be planned' using errcode = '22023';
  end if;
  if p_id is not null then
    select * into previous from public.diary_entries where id = p_id and owner_id = subject for update;
    if not found then raise exception 'Entry unavailable' using errcode = '42501'; end if;
    details.origin := previous.origin;
    details.food_id := previous.food_id;
    details.meal_id := previous.meal_id;
    details.title := previous.title;
    details.unit := previous.unit;
    details.values_per_unit := previous.values_per_unit;
    details.components := previous.components;
  end if;
  if p_id is null or p_refresh then
    if details.origin = 'food' then
      select * into f from public.foods where id = details.food_id and archived_at is null;
      if not found then raise exception 'Food unavailable' using errcode = '22023'; end if;
      if details.unit = f.basis then
        factor := 1;
      else
        select (x->>'quantity')::numeric into factor from jsonb_array_elements(f.servings) x where x->>'name' = details.unit;
      end if;
      if factor is null then raise exception 'Serving unavailable' using errcode = '22023'; end if;
      details.title := f.name;
      select jsonb_object_agg(k, (v::text)::numeric * factor / 100)
        into details.values_per_unit from jsonb_each_text(private.food_nutrients(f)) as n(k,v);
      details.components := jsonb_build_array(jsonb_build_object(
        'food_id', f.id, 'title', f.name, 'basis', f.basis, 'basis_quantity', factor, 'nutrition', private.food_nutrients(f)));
      details.meal_id := null;
    elsif details.origin = 'meal' then
      select * into meal from public.meals where id = details.meal_id and (owner_id = subject or shared);
      if not found then raise exception 'Meal unavailable' using errcode = '22023'; end if;
      with ingredients as (
        select source_food.id, source_food.name, source_food.basis, x.quantity / meal.portions as amount, private.food_nutrients(source_food) as nutrition
        from jsonb_to_recordset(meal.ingredients) x(food_id uuid, quantity numeric)
        join public.foods source_food on source_food.id = x.food_id and source_food.archived_at is null
      ), totals as (
        select k, case when bool_or(v is null) then null else sum(v::numeric * amount / 100) end as value
        from ingredients, lateral jsonb_each_text(nutrition) n(k,v) group by k
      )
      select (select jsonb_object_agg(k, value) from totals),
        (select jsonb_agg(jsonb_build_object('food_id', id, 'title', name, 'basis', basis, 'basis_quantity', amount, 'nutrition', nutrition)) from ingredients)
      into details.values_per_unit, details.components;
      if coalesce(jsonb_array_length(details.components), 0) <> jsonb_array_length(meal.ingredients) then
        raise exception 'Meal ingredient unavailable' using errcode = '22023';
      end if;
      details.title := meal.name;
      details.unit := 'portion';
      details.food_id := null;
    elsif details.origin = 'custom' and p_id is null then
      details.food_id := null;
      details.meal_id := null;
      details.unit := 'portion';
      details.components := '[]'::jsonb;
      if coalesce((details.values_per_unit->>'saturated')::numeric, 0) +
        coalesce((details.values_per_unit->>'unsaturated')::numeric, 0) >
        (details.values_per_unit->>'fat')::numeric + 0.5 then
        raise exception 'Invalid fat components' using errcode = '22023';
      end if;
    end if;
  end if;
  insert into public.diary_entries (
    id, owner_id, logged_on, logged_time, timezone, title, notes, category, status, quantity, origin,
    food_id, meal_id, unit, values_per_unit, components, actor_id
  ) values (
    coalesce(p_id, gen_random_uuid()), subject, details.logged_on, date_trunc('minute', details.logged_time::interval)::time,
    coalesce(previous.timezone, zone), btrim(details.title), nullif(btrim(details.notes), ''), nullif(btrim(details.category), ''),
    details.status, details.quantity, details.origin, details.food_id, details.meal_id, details.unit,
    details.values_per_unit, details.components, actor
  ) on conflict (id) do update set
    logged_on = excluded.logged_on, logged_time = excluded.logged_time, title = excluded.title,
    notes = excluded.notes, category = excluded.category, status = excluded.status, quantity = excluded.quantity,
    unit = excluded.unit, values_per_unit = excluded.values_per_unit, components = excluded.components,
    actor_id = actor, updated_at = now()
  returning id into saved;
  if actor <> subject then
    insert into private.audit_logs (actor_id, subject_id, action, resource_id)
      values (actor, subject, case when p_id is null then 'trainer_diary_created' else 'trainer_diary_updated' end, saved);
  end if;
  return saved;
end;
$$;

create function public.remove_diary_entry(p_id uuid, p_subject uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  subject uuid := coalesce(p_subject, actor);
begin
  perform private.lock_fitness_subject(subject);
  delete from public.diary_entries where id = p_id and owner_id = subject;
  if not found then raise exception 'Entry unavailable' using errcode = '42501'; end if;
  if actor <> subject then
    insert into private.audit_logs (actor_id, subject_id, action, resource_id)
      values (actor, subject, 'trainer_diary_deleted', p_id);
  end if;
end;
$$;

create function public.copy_diary(p_from date, p_to date, p_id uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  zone text;
  copied integer;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for share;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
  select timezone into zone from public.profiles where user_id = actor;
  insert into public.diary_entries (
    owner_id, logged_on, logged_time, timezone, title, notes, category, status, quantity,
    origin, food_id, meal_id, unit, values_per_unit, components, actor_id
  )
  select actor, p_to, logged_time, zone, title, notes, category,
    case when p_to > (now() at time zone zone)::date then 'planned' else status end,
    quantity, origin, food_id, meal_id, unit, values_per_unit, components, actor
  from public.diary_entries where owner_id = actor and logged_on = p_from and (p_id is null or id = p_id)
  order by logged_time, id limit 250;
  get diagnostics copied = row_count;
  return copied;
end;
$$;

create table public.water_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  logged_on date not null,
  millilitres integer not null check (millilitres between 1 and 20000),
  created_at timestamptz not null default now()
);
create index water_entries_owner_day_idx on public.water_entries (owner_id, logged_on);
alter table public.water_entries enable row level security;
revoke all on public.water_entries from public, anon, authenticated;
grant select, delete, insert (logged_on, millilitres), update (millilitres) on public.water_entries to authenticated;
create policy "Manage own water entries" on public.water_entries for all to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()))
  with check ((select private.account_active()) and owner_id = (select auth.uid()));

create table public.nutrition_targets (
  revision bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  effective_on date not null,
  targets jsonb not null,
  previous jsonb,
  actor_id uuid references auth.users(id) on delete set null,
  reason text check (char_length(reason) <= 500),
  created_at timestamptz not null default now()
);
create index nutrition_targets_owner_day_idx on public.nutrition_targets (owner_id, effective_on desc, revision desc);
alter table public.nutrition_targets enable row level security;
revoke all on public.nutrition_targets from public, anon, authenticated;
grant select on public.nutrition_targets to authenticated;
create policy "Read own nutrition targets" on public.nutrition_targets for select to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()));

create function public.save_nutrition_targets(p_day date, p_targets jsonb, p_reason text, p_subject uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  subject uuid := coalesce(p_subject, actor);
  zone text;
  old_targets jsonb;
begin
  perform private.lock_fitness_subject(subject);
  perform pg_advisory_xact_lock(hashtextextended(subject::text, 20473021));
  select timezone into zone from public.profiles where user_id = subject;
  if p_day is null or p_day < (now() at time zone zone)::date or
    private.nutrients_valid(p_targets - 'water') is distinct from true or not (p_targets ? 'water') or
    (p_targets->'water' <> 'null' and (
      jsonb_typeof(p_targets->'water') <> 'number' or (p_targets->>'water')::numeric not between 0 and 20000
    )) then
    raise exception 'Invalid targets' using errcode = '22023';
  end if;
  select targets into old_targets from public.nutrition_targets where owner_id = subject and effective_on <= p_day
    order by effective_on desc, revision desc limit 1;
  insert into public.nutrition_targets (owner_id, effective_on, targets, previous, actor_id, reason)
    values (subject, p_day, p_targets, old_targets, actor, nullif(btrim(p_reason), ''));
  insert into private.audit_logs (actor_id, subject_id, action, reason)
    values (actor, subject, 'nutrition_targets_changed', nullif(btrim(p_reason), ''));
end;
$$;

revoke execute on function public.save_meal(uuid, text, text, numeric, boolean, jsonb), public.remove_meal(uuid),
  public.save_diary_entry(uuid, jsonb, boolean, uuid), public.remove_diary_entry(uuid, uuid), public.copy_diary(date, date, uuid),
  public.save_nutrition_targets(date, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.save_meal(uuid, text, text, numeric, boolean, jsonb), public.remove_meal(uuid),
  public.save_diary_entry(uuid, jsonb, boolean, uuid), public.remove_diary_entry(uuid, uuid), public.copy_diary(date, date, uuid),
  public.save_nutrition_targets(date, jsonb, text, uuid) to authenticated;
