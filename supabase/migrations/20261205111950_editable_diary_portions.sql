alter table public.diary_entries
  add column portion_count numeric(9,3) check (portion_count between 0.001 and 100000),
  add column portion_size text check (char_length(btrim(portion_size)) between 1 and 60),
  add constraint diary_measured_portions check (
    (portion_count is null and portion_size is null) or
    (portion_count is not null and origin = 'food' and unit in ('g', 'ml'))
  );

create or replace function public.save_diary_entry(p_id uuid, p_entry jsonb, p_refresh boolean default false, p_subject uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  subject uuid := coalesce(p_subject, actor);
  previous public.diary_entries;
  details public.diary_entries := jsonb_populate_record(null::public.diary_entries, p_entry);
  measurement_requested boolean := p_entry ? 'portion_count';
  f public.foods;
  meal public.meals;
  factor numeric;
  source_nutrients jsonb;
  saved_basis text;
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
    if not (p_entry ? 'category') then details.category := previous.category; end if;
    if measurement_requested then
      details.portion_size := coalesce(previous.portion_size,
        case when previous.unit not in ('g', 'ml') then previous.unit end);
    else
      details.portion_count := previous.portion_count;
      details.portion_size := previous.portion_size;
    end if;
  end if;
  if (measurement_requested and details.portion_count is null) or
     (details.portion_count is not null and details.origin is distinct from 'food') then
    raise exception 'Invalid food portions' using errcode = '22023';
  end if;
  if p_id is not null and details.portion_count is not null and previous.unit not in ('g', 'ml') then
    saved_basis := previous.components->0->>'basis';
    if saved_basis is null or saved_basis not in ('g', 'ml') then
      raise exception 'Saved measurement unavailable' using errcode = '22023';
    end if;
    details.unit := saved_basis;
    if p_refresh is not true then
      source_nutrients := previous.components->0->'nutrition';
      if private.nutrients_valid(source_nutrients) is distinct from true then
        raise exception 'Saved nutrition unavailable' using errcode = '22023';
      end if;
      factor := 1;
      details.components := jsonb_set(details.components, '{0,basis_quantity}', '1'::jsonb);
    end if;
  end if;
  if p_id is null or p_refresh then
    if details.origin = 'food' then
      select * into f from public.foods where id = details.food_id and archived_at is null;
      if not found then raise exception 'Food unavailable' using errcode = '22023'; end if;
      if details.portion_count is not null and details.unit is distinct from f.basis then
        raise exception 'Food measurement unit changed' using errcode = '22023';
      end if;
      if p_id is null and details.portion_size is not null and not exists (
        select 1 from jsonb_array_elements(f.servings) x where x->>'name' = details.portion_size
      ) then
        raise exception 'Serving unavailable' using errcode = '22023';
      end if;
      if details.unit = f.basis then
        factor := 1;
      else
        select (x->>'quantity')::numeric into factor from jsonb_array_elements(f.servings) x where x->>'name' = details.unit;
      end if;
      if factor is null then raise exception 'Serving unavailable' using errcode = '22023'; end if;
      details.title := f.name;
      source_nutrients := private.food_nutrients(f);
      details.components := jsonb_build_array(jsonb_build_object(
        'food_id', f.id, 'title', f.name, 'basis', f.basis, 'basis_quantity', factor, 'nutrition', source_nutrients));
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
  if source_nutrients is not null then
    select jsonb_object_agg(k, v::numeric * factor / 100)
      into details.values_per_unit from jsonb_each_text(source_nutrients) as n(k,v);
  end if;
  insert into public.diary_entries (
    id, owner_id, logged_on, logged_time, timezone, title, notes, category, status, quantity, origin,
    food_id, meal_id, unit, values_per_unit, components, actor_id, portion_count, portion_size
  ) values (
    coalesce(p_id, gen_random_uuid()), subject, details.logged_on, date_trunc('minute', details.logged_time::interval)::time,
    coalesce(previous.timezone, zone), btrim(details.title), nullif(btrim(details.notes), ''), nullif(btrim(details.category), ''),
    details.status, details.quantity, details.origin, details.food_id, details.meal_id, details.unit,
    details.values_per_unit, details.components, actor, details.portion_count, details.portion_size
  ) on conflict (id) do update set
    logged_on = excluded.logged_on, logged_time = excluded.logged_time, title = excluded.title,
    notes = excluded.notes, category = excluded.category, status = excluded.status, quantity = excluded.quantity,
    unit = excluded.unit, values_per_unit = excluded.values_per_unit, components = excluded.components,
    portion_count = excluded.portion_count, portion_size = excluded.portion_size,
    actor_id = actor, updated_at = now()
  returning id into saved;
  if actor <> subject then
    insert into private.audit_logs (actor_id, subject_id, action, resource_id)
      values (actor, subject, case when p_id is null then 'trainer_diary_created' else 'trainer_diary_updated' end, saved);
  end if;
  return saved;
end;
$$;

create or replace function public.copy_diary(p_from date, p_to date, p_id uuid default null)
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
    origin, food_id, meal_id, unit, values_per_unit, components, actor_id, portion_count, portion_size
  )
  select actor, p_to, logged_time, zone, title, notes, category,
    case when p_to > (now() at time zone zone)::date then 'planned' else status end,
    quantity, origin, food_id, meal_id, unit, values_per_unit, components, actor, portion_count, portion_size
  from public.diary_entries where owner_id = actor and logged_on = p_from and (p_id is null or id = p_id)
  order by logged_time, id limit 250;
  get diagnostics copied = row_count;
  return copied;
end;
$$;
