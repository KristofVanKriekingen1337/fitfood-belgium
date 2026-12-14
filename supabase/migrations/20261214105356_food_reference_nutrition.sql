-- Preserve historical foreign keys. Only canonical rows appear in the picker.
alter table public.food_categories add column mapped_to text references public.food_categories(id);
insert into public.food_categories (id,name_en,name_nl) values
  ('fruit','Fruits','Fruit'), ('fish','Fish and seafood','Vis en zeevruchten'),
  ('bread','Bread and bakery','Brood en gebak'), ('grains','Grains and cereals','Granen en ontbijtgranen'),
  ('pasta','Pasta and rice','Pasta en rijst'), ('prepared','Ready meals','Kant-en-klaarmaaltijden'),
  ('eggs','Eggs','Eieren'), ('legumes','Legumes','Peulvruchten'),
  ('nuts','Nuts and seeds','Noten en zaden'), ('sweets','Sweets and chocolate','Snoep en chocolade'),
  ('protein-bars','Protein bars','Eiwitrepen'), ('protein-powders','Protein powders','Eiwitpoeders'),
  ('oils','Oils and fats','Oliën en vetten'), ('sauces','Sauces and condiments','Sauzen en smaakmakers'),
  ('spreads','Spreads','Smeersels'), ('frozen','Frozen foods','Diepvriesproducten')
on conflict (id) do update set name_en=excluded.name_en, name_nl=excluded.name_nl;
update public.food_categories set mapped_to = case id when 'rice' then 'pasta' else 'supplements' end
where id in ('rice','protein-products');
update public.food_categories set mapped_to = 'other'
where mapped_to is null and id not in (
  'fruit','vegetables','meat','fish','dairy','plant-based','eggs','bread','grains','pasta',
  'legumes','nuts','snacks','sweets','protein-bars','protein-powders','supplements','drinks',
  'oils','sauces','spreads','prepared','frozen','other'
);

-- Retain enough precision to recover a label on a non-100 reference amount.
alter table public.foods
  drop constraint food_fat_components,
  add constraint food_fat_components check (
    fat is null or coalesce(saturated,0) + coalesce(unsaturated,0) <= fat + 0.500000001
  ),
  add column reference_amount numeric not null default 100 check (reference_amount between 0.001 and 100000),
  add column fiber numeric check (fiber between 0 and 1000),
  add column sugar numeric check (sugar between 0 and 1000),
  add column salt numeric check (salt between 0 and 1000),
  alter column kcal type numeric,
  alter column protein type numeric,
  alter column carbs type numeric,
  alter column fat type numeric,
  alter column saturated type numeric,
  alter column unsaturated type numeric;

create or replace function public.save_food(p_id uuid, p_food jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  f public.foods;
  saved uuid;
  previous public.foods;
  item jsonb;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for share;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
  if p_id is not null then
    select * into previous from public.foods where id = p_id and archived_at is null
      and (creator_id = actor or private.has_role('admin')) for update;
    if not found then raise exception 'Food unavailable' using errcode = '42501'; end if;
  end if;
  f := jsonb_populate_record(null::public.foods, p_food);
  if p_food ? 'reference_amount' and (f.reference_amount is null or f.reference_amount <> round(f.reference_amount,3)) then
    raise exception 'Invalid reference amount' using errcode = '23514';
  end if;
  f.reference_amount := coalesce(f.reference_amount, 100);
  if least(f.kcal,f.protein,f.carbs,f.fat,f.saturated,f.unsaturated,f.fiber,f.sugar,f.salt) < 0 or f.reference_amount not between 0.001 and 100000 or
     f.saturated > f.fat or f.unsaturated > f.fat or
     f.saturated + f.unsaturated > f.fat + least(0.5, f.reference_amount * 0.005) then
    raise exception 'Invalid reference amount or fat components' using errcode = '23514';
  end if;
  -- Older clients omit the reference amount and submit values per 100.
  if f.reference_amount = 100 then
    f.kcal := round(f.kcal, 3);
    f.protein := round(f.protein, 3);
    f.carbs := round(f.carbs, 3);
    f.fat := round(f.fat, 3);
    f.saturated := round(f.saturated, 3);
    f.unsaturated := round(f.unsaturated, 3);
    f.fiber := round(f.fiber, 3);
    f.sugar := round(f.sugar, 3);
    f.salt := round(f.salt, 3);
  else
    f.kcal := round(f.kcal * 100 / f.reference_amount, 9);
    f.protein := round(f.protein * 100 / f.reference_amount, 9);
    f.carbs := round(f.carbs * 100 / f.reference_amount, 9);
    f.fat := round(f.fat * 100 / f.reference_amount, 9);
    f.saturated := round(f.saturated * 100 / f.reference_amount, 9);
    f.unsaturated := round(f.unsaturated * 100 / f.reference_amount, 9);
    f.fiber := round(f.fiber * 100 / f.reference_amount, 9);
    f.sugar := round(f.sugar * 100 / f.reference_amount, 9);
    f.salt := round(f.salt * 100 / f.reference_amount, 9);
  end if;
  if not (p_food ? 'reference_amount') then
    f.reference_amount := coalesce(previous.reference_amount,100);
  end if;
  if not (p_food ? 'fiber') then f.fiber := previous.fiber; end if;
  if not (p_food ? 'sugar') then f.sugar := previous.sugar; end if;
  if not (p_food ? 'salt') then f.salt := previous.salt; end if;
  select coalesce(mapped_to, id) into f.category_id from public.food_categories where id = f.category_id;
  if f.category_id is null or f.name is null or char_length(btrim(f.name)) < 2 then
    raise exception 'Invalid food' using errcode = '23514';
  end if;
  for item in select value from jsonb_array_elements(f.links) loop
    if item->>'url' is null or position(chr(92) in item->>'url') > 0 or item->>'url' !~* '^https?://[[:alnum:]]([[:alnum:]-]*[[:alnum:]])?([.][[:alnum:]]([[:alnum:]-]*[[:alnum:]])?)*(:[0-9]{1,5})?([/?#][^[:space:][:cntrl:]]*)?$'
       or substring(item->>'url' from '(?i)^https?://[^/:?#]+:([0-9]+)')::numeric > 65535 then
      raise exception 'Invalid purchase URL' using errcode = '23514';
    end if;
  end loop;
  select coalesce(jsonb_agg(item_value || jsonb_build_object('retailer',
    coalesce(nullif(btrim(item_value->>'retailer'),''),left(split_part(item_value->>'url','/',3),80)))), '[]')
    into f.links from jsonb_array_elements(f.links) item_value;
  insert into public.foods (
    id, creator_id, name, name_en, name_nl, brand, description, category_id, basis, kcal, protein, carbs,
    fat, saturated, unsaturated, fiber, sugar, salt, reference_amount, servings, barcodes, links
  ) values (
    coalesce(p_id, gen_random_uuid()), actor, btrim(f.name), nullif(btrim(f.name_en), ''), nullif(btrim(f.name_nl), ''),
    nullif(btrim(f.brand), ''), nullif(btrim(f.description), ''), f.category_id, f.basis, f.kcal, f.protein, f.carbs,
    f.fat, f.saturated, f.unsaturated, f.fiber, f.sugar, f.salt, f.reference_amount,
    coalesce(f.servings, '[]'::jsonb), coalesce(f.barcodes, '{}'), coalesce(f.links, '[]'::jsonb)
  )
  on conflict (id) do update set
    name = excluded.name, name_en = excluded.name_en, name_nl = excluded.name_nl, brand = excluded.brand,
    description = excluded.description, category_id = excluded.category_id, basis = excluded.basis, kcal = excluded.kcal,
    protein = excluded.protein, carbs = excluded.carbs, fat = excluded.fat, saturated = excluded.saturated,
    unsaturated = excluded.unsaturated, servings = excluded.servings, barcodes = excluded.barcodes,
    fiber = excluded.fiber, sugar = excluded.sugar, salt = excluded.salt, reference_amount = excluded.reference_amount,
    links = excluded.links, updated_at = now()
  returning id into saved;
  return saved;
end;
$$;

create or replace function public.search_foods(
  p_search text default '', p_category text default null, p_metric text default 'name',
  p_descending boolean default false, p_min numeric default null, p_max numeric default null,
  p_favorites boolean default false, p_offset integer default 0
)
returns setof public.foods language sql stable security invoker set search_path = '' as $$
  with settings as (
    select btrim(left(coalesce(p_search, ''), 100)) as term, websearch_to_tsquery('simple', left(p_search, 100)) as words
  )
  select f.*
  from public.foods f join public.food_categories c on c.id = f.category_id cross join settings s
  cross join lateral (
    select case replace(p_metric, '_per_kcal', '')
      when 'kcal' then f.kcal when 'protein' then f.protein when 'carbs' then f.carbs
      when 'fat' then f.fat when 'saturated' then f.saturated when 'unsaturated' then f.unsaturated
      when 'fiber' then f.fiber when 'sugar' then f.sugar when 'salt' then f.salt
      when 'fat_ratio' then f.unsaturated / nullif(f.saturated, 0)
    end as value
  ) base_value
  cross join lateral (
    select case when right(p_metric, 9) = '_per_kcal' then base_value.value * 100 / nullif(f.kcal, 0)
      else base_value.value end as metric_value
  ) m
  where f.archived_at is null and (p_category is null or f.category_id = p_category or c.mapped_to = p_category)
    and (s.term = '' or f.barcodes @> array[s.term] or f.search_terms @@ s.words
      or strpos(lower(f.brand), lower(s.term)) > 0
      or strpos(lower(f.name_en), lower(s.term)) > 0 or strpos(lower(f.name_nl), lower(s.term)) > 0
      or strpos(lower(f.name), lower(s.term)) > 0
      or to_tsvector('simple', c.name_en || ' ' || c.name_nl) @@ s.words)
    and (p_min is null or m.metric_value >= p_min) and (p_max is null or m.metric_value <= p_max)
    and (not coalesce(p_favorites, false) or exists (select 1 from public.food_favorites ff where ff.food_id = f.id))
  order by case when p_descending then m.metric_value end desc nulls last,
    case when not p_descending then m.metric_value end asc nulls last,
    case when p_metric = 'name' and p_descending then lower(f.name) end desc nulls last,
    lower(f.name), f.id
  limit 24 offset least(greatest(coalesce(p_offset, 0), 0), 10000);
$$;
