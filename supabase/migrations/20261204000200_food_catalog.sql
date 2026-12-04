create table public.food_categories (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,39}$'),
  name_en text not null check (char_length(btrim(name_en)) between 2 and 60),
  name_nl text not null check (char_length(btrim(name_nl)) between 2 and 60)
);

insert into public.food_categories values
  ('fruit', 'Fruit', 'Fruit'), ('vegetables', 'Vegetables', 'Groenten'),
  ('meat', 'Meat', 'Vlees'), ('fish', 'Fish', 'Vis'),
  ('dairy', 'Dairy', 'Zuivel'), ('plant-based', 'Plant-based alternatives', 'Plantaardige alternatieven'),
  ('bread', 'Bread', 'Brood'), ('grains', 'Grains', 'Granen'), ('pasta', 'Pasta', 'Pasta'),
  ('rice', 'Rice', 'Rijst'), ('snacks', 'Snacks', 'Tussendoortjes'),
  ('drinks', 'Drinks', 'Dranken'), ('supplements', 'Supplements', 'Supplementen'),
  ('protein-products', 'Protein products', 'Eiwitproducten'),
  ('prepared', 'Prepared foods', 'Bereide voeding'), ('other', 'Other', 'Overig');

alter table public.food_categories enable row level security;
revoke all on public.food_categories from public, anon, authenticated;
grant select on public.food_categories to authenticated;
grant insert, update, delete on public.food_categories to authenticated;
create policy "Read food categories" on public.food_categories for select to authenticated
  using ((select private.account_active()));
create policy "Manage food categories as admin" on public.food_categories for all to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

create function private.food_options_valid(p_servings jsonb, p_barcodes text[], p_links jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p_servings) <> 'array' or jsonb_typeof(p_links) <> 'array' then false
  else cardinality(p_barcodes) <= 16 and jsonb_array_length(p_links) <= 12 and jsonb_array_length(p_servings) <= 20
    and not exists (select 1 from unnest(p_barcodes) b where b is null or b !~ '^[0-9]{6,18}$')
    and cardinality(p_barcodes) = (select count(distinct b) from unnest(p_barcodes) b)
    and not exists (
      select 1 from jsonb_array_elements(p_servings) x
      where jsonb_typeof(x) <> 'object' or coalesce(char_length(btrim(x->>'name')), 0) not between 1 and 60
        or case when jsonb_typeof(x->'quantity') = 'number' then (x->>'quantity')::numeric not between 0.001 and 100000
          else true end
    )
    and jsonb_array_length(p_servings) = (select count(distinct lower(btrim(x->>'name'))) from jsonb_array_elements(p_servings) x)
    and not exists (
      select 1 from jsonb_array_elements(p_links) x
      where jsonb_typeof(x) <> 'object' or coalesce(char_length(btrim(x->>'retailer')), 0) not between 1 and 80
        or coalesce(char_length(x->>'url'), 0) not between 8 and 500
        or coalesce(x->>'url', '') !~* '^https?://[^[:space:]@/]+[^[:space:]]*$'
    )
  end;
$$;
revoke execute on function private.food_options_valid(jsonb, text[], jsonb) from public, anon, authenticated;

create table public.foods (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references auth.users(id) on delete set null,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  name_en text check (char_length(name_en) <= 120),
  name_nl text check (char_length(name_nl) <= 120),
  brand text check (char_length(brand) <= 100),
  description text check (char_length(description) <= 1000),
  category_id text not null references public.food_categories(id),
  basis text not null check (basis in ('g', 'ml')),
  kcal numeric(8,3) check (kcal between 0 and 9999),
  protein numeric(7,3) check (protein between 0 and 1000),
  carbs numeric(7,3) check (carbs between 0 and 1000),
  fat numeric(7,3) check (fat between 0 and 1000),
  saturated numeric(7,3) check (saturated between 0 and 1000),
  unsaturated numeric(7,3) check (unsaturated between 0 and 1000),
  servings jsonb not null default '[]',
  barcodes text[] not null default '{}',
  links jsonb not null default '[]',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_terms tsvector generated always as (
    to_tsvector('simple', name || ' ' || coalesce(name_en, '') || ' ' || coalesce(name_nl, '') || ' ' || coalesce(brand, ''))
  ) stored,
  constraint food_fat_components check (fat is null or coalesce(saturated, 0) + coalesce(unsaturated, 0) <= fat + 0.5),
  constraint food_options_valid check (private.food_options_valid(servings, barcodes, links))
);

create index foods_search_idx on public.foods using gin (search_terms) where archived_at is null;
create index foods_barcode_idx on public.foods using gin (barcodes) where archived_at is null;
create index foods_catalog_idx on public.foods (category_id, name, id) where archived_at is null;
create index foods_creator_idx on public.foods (creator_id);
alter table public.foods enable row level security;
revoke all on public.foods from public, anon, authenticated;
grant select on public.foods to authenticated;
create policy "Read active catalog foods" on public.foods for select to authenticated using (
  (select private.account_active()) and (
    archived_at is null or creator_id = (select auth.uid()) or (select private.has_role('admin'))
  )
);

create function public.save_food(p_id uuid, p_food jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  f public.foods;
  saved uuid;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for share;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
  if p_id is not null then
    perform 1 from public.foods where id = p_id and archived_at is null
      and (creator_id = actor or private.has_role('admin')) for update;
    if not found then raise exception 'Food unavailable' using errcode = '42501'; end if;
  end if;
  f := jsonb_populate_record(null::public.foods, p_food);
  insert into public.foods (
    id, creator_id, name, name_en, name_nl, brand, description, category_id, basis, kcal, protein, carbs,
    fat, saturated, unsaturated, servings, barcodes, links
  ) values (
    coalesce(p_id, gen_random_uuid()), actor, btrim(f.name), nullif(btrim(f.name_en), ''), nullif(btrim(f.name_nl), ''),
    nullif(btrim(f.brand), ''), nullif(btrim(f.description), ''), f.category_id, f.basis, f.kcal, f.protein, f.carbs,
    f.fat, f.saturated, f.unsaturated, coalesce(f.servings, '[]'::jsonb), coalesce(f.barcodes, '{}'), coalesce(f.links, '[]'::jsonb)
  )
  on conflict (id) do update set
    name = excluded.name, name_en = excluded.name_en, name_nl = excluded.name_nl, brand = excluded.brand,
    description = excluded.description, category_id = excluded.category_id, basis = excluded.basis, kcal = excluded.kcal,
    protein = excluded.protein, carbs = excluded.carbs, fat = excluded.fat, saturated = excluded.saturated,
    unsaturated = excluded.unsaturated, servings = excluded.servings, barcodes = excluded.barcodes,
    links = excluded.links, updated_at = now()
  returning id into saved;
  return saved;
end;
$$;

create function public.archive_food(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for share;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
  update public.foods set archived_at = now(), updated_at = now() where id = p_id
    and archived_at is null and (creator_id = actor or private.has_role('admin'));
  if not found then raise exception 'Food unavailable' using errcode = '42501'; end if;
end;
$$;

create table public.food_favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  food_id uuid not null references public.foods(id) on delete cascade,
  primary key (user_id, food_id)
);
alter table public.food_favorites enable row level security;
revoke all on public.food_favorites from public, anon, authenticated;
grant select, delete on public.food_favorites to authenticated;
grant insert (food_id) on public.food_favorites to authenticated;
create policy "Read own food favorites" on public.food_favorites for select to authenticated
  using ((select private.account_active()) and user_id = (select auth.uid()));
create policy "Remove own food favorites" on public.food_favorites for delete to authenticated
  using ((select private.account_active()) and user_id = (select auth.uid()));
create policy "Add own food favorites" on public.food_favorites for insert to authenticated with check (
  (select private.account_active()) and user_id = (select auth.uid()) and
  exists (select 1 from public.foods where id = food_id and archived_at is null)
);

create table public.food_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid default auth.uid() references auth.users(id) on delete set null,
  food_id uuid not null references public.foods(id),
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index food_reports_open_idx on public.food_reports (reporter_id, food_id) where resolved_at is null;
alter table public.food_reports enable row level security;
revoke all on public.food_reports from public, anon, authenticated;
grant select, insert (food_id, reason), update (resolved_at) on public.food_reports to authenticated;
create policy "Read own or administer food reports" on public.food_reports for select to authenticated using (
  (select private.account_active()) and (reporter_id = (select auth.uid()) or (select private.has_role('admin')))
);
create policy "Report active foods" on public.food_reports for insert to authenticated with check (
  (select private.account_active()) and reporter_id = (select auth.uid()) and
  exists (select 1 from public.foods where id = food_id and archived_at is null)
);
create policy "Resolve food reports as admin" on public.food_reports for update to authenticated
  using ((select private.has_role('admin'))) with check ((select private.has_role('admin')));

create function public.search_foods(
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
      when 'fat_ratio' then f.unsaturated / nullif(f.saturated, 0)
    end as value
  ) base_value
  cross join lateral (
    select case when right(p_metric, 9) = '_per_kcal' then base_value.value * 100 / nullif(f.kcal, 0)
      else base_value.value end as metric_value
  ) m
  where f.archived_at is null and (p_category is null or f.category_id = p_category)
    and (s.term = '' or f.barcodes @> array[s.term] or f.search_terms @@ s.words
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

revoke execute on function public.save_food(uuid, jsonb), public.archive_food(uuid),
  public.search_foods(text, text, text, boolean, numeric, numeric, boolean, integer) from public, anon, authenticated;
grant execute on function public.save_food(uuid, jsonb), public.archive_food(uuid),
  public.search_foods(text, text, text, boolean, numeric, numeric, boolean, integer) to authenticated;
