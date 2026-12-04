create schema private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table private.account_controls (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'suspended', 'banned', 'deletion_pending')),
  adult_attested_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create table private.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('trainer', 'admin')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table private.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  subject_id uuid references auth.users(id) on delete set null,
  action text not null,
  resource_id uuid,
  reason text,
  created_at timestamptz not null default now()
);

create index audit_logs_subject_created_idx on private.audit_logs (subject_id, created_at desc);
alter table private.account_controls enable row level security;
alter table private.user_roles enable row level security;
alter table private.audit_logs enable row level security;
revoke all on private.account_controls, private.user_roles, private.audit_logs from public, anon, authenticated;

create function private.account_active()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.account_controls c
    where c.user_id = (select auth.uid()) and c.status = 'active'
  );
$$;

create function private.has_role(wanted_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.account_active() and exists (
    select 1 from private.user_roles r
    where r.user_id = (select auth.uid()) and r.role = wanted_role
  );
$$;

revoke execute on function private.account_active(), private.has_role(text) from public, anon, authenticated;
grant execute on function private.account_active(), private.has_role(text) to authenticated;

create function private.lock_fitness_subject(p_subject uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_subject is distinct from (select auth.uid()) then
    raise exception 'Fitness data is unavailable' using errcode = '42501';
  end if;
  perform 1 from private.account_controls where user_id = p_subject and status = 'active' for share;
  if not found then raise exception 'Account is restricted' using errcode = '42501'; end if;
end;
$$;
revoke execute on function private.lock_fitness_subject(uuid) from public, anon, authenticated;

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(btrim(display_name)) between 2 and 60),
  avatar text not null default 'bolt' check (avatar in ('bolt', 'peak', 'orbit')),
  language text not null default 'en' check (language in ('en', 'nl')),
  timezone text not null default 'Europe/Brussels',
  units text not null default 'metric' check (units in ('metric', 'imperial')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;

create policy "Read own active profile" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) and (select private.account_active()));

create function private.validate_timezone(value text)
returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = value);
$$;
revoke execute on function private.validate_timezone(text) from public, anon, authenticated;

create function public.get_account()
returns table (status text, trainer boolean, admin boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(c.status, 'onboarding'), private.has_role('trainer'), private.has_role('admin')
  from auth.users u left join private.account_controls c on c.user_id = u.id
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null;
$$;

create function public.complete_onboarding(
  p_username text, p_display_name text, p_avatar text, p_language text, p_timezone text,
  p_units text, p_adult boolean
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
begin
  if actor is null or p_adult is distinct from true or not exists (
    select 1 from auth.users u where u.id = actor and u.email_confirmed_at is not null
  ) then
    raise exception 'Onboarding is not available' using errcode = '42501';
  end if;
  if not private.validate_timezone(p_timezone) then
    raise exception 'Invalid time zone' using errcode = '22023';
  end if;
  insert into private.account_controls (user_id, adult_attested_at)
  values (actor, now()) on conflict (user_id) do nothing;
  if not private.account_active() then
    raise exception 'Account is restricted' using errcode = '42501';
  end if;
  insert into public.profiles (user_id, username, display_name, avatar, language, timezone, units)
  values (actor, p_username, btrim(p_display_name), p_avatar, p_language, p_timezone, p_units)
  on conflict (user_id) do nothing;
end;
$$;

create function public.update_profile(
  p_username text, p_display_name text, p_avatar text, p_language text, p_timezone text, p_units text
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from private.account_controls where user_id = (select auth.uid()) and status = 'active' for share
  ) then
    raise exception 'Account is restricted' using errcode = '42501';
  end if;
  if not private.validate_timezone(p_timezone) then
    raise exception 'Invalid time zone' using errcode = '22023';
  end if;
  update public.profiles set
    username = p_username, display_name = btrim(p_display_name), avatar = p_avatar,
    language = p_language, timezone = p_timezone, units = p_units
  where user_id = (select auth.uid());
end;
$$;

create table public.trainer_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references auth.users(id) on delete cascade,
  biography text not null check (char_length(btrim(biography)) between 3 and 1000),
  specialties text not null check (char_length(btrim(specialties)) between 3 and 1000),
  qualifications text not null check (char_length(btrim(qualifications)) between 3 and 1000),
  experience text not null check (char_length(btrim(experience)) between 3 and 1000),
  motivation text not null check (char_length(btrim(motivation)) between 3 and 1000),
  website_url text check (char_length(website_url) <= 500 and website_url ~* '^https?://[^[:space:]]+$'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'revoked')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null
);

create index trainer_applications_applicant_idx on public.trainer_applications (applicant_id, created_at desc);
create unique index trainer_applications_open_idx on public.trainer_applications (applicant_id)
  where status in ('pending', 'approved');
alter table public.trainer_applications enable row level security;
revoke all on public.trainer_applications from public, anon, authenticated;
grant select on public.trainer_applications to authenticated;
create policy "Read own or administer applications" on public.trainer_applications for select to authenticated
  using ((select private.account_active()) and (applicant_id = (select auth.uid()) or (select private.has_role('admin'))));

create function public.apply_as_trainer(
  p_biography text, p_specialties text, p_qualifications text, p_experience text,
  p_motivation text, p_website_url text
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from private.account_controls where user_id = (select auth.uid()) and status = 'active' for share
  ) then
    raise exception 'Account is restricted' using errcode = '42501';
  end if;
  insert into public.trainer_applications (applicant_id, biography, specialties, qualifications, experience, motivation, website_url)
    values ((select auth.uid()), btrim(p_biography), btrim(p_specialties), btrim(p_qualifications), btrim(p_experience), btrim(p_motivation), nullif(btrim(p_website_url), ''));
end;
$$;

create function public.review_trainer(p_application uuid, p_decision text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  application public.trainer_applications;
  actor uuid := (select auth.uid());
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for share;
  if not found or not private.has_role('admin') then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  select * into application from public.trainer_applications where id = p_application for update;
  if not found or application.applicant_id = actor then
    raise exception 'Application unavailable' using errcode = '42501';
  end if;
  if p_decision is null or p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 or not (
    (application.status = 'pending' and p_decision in ('approved', 'rejected')) or
    (application.status = 'approved' and p_decision = 'revoked')
  ) then
    raise exception 'Invalid application decision' using errcode = '22023';
  end if;
  if p_decision = 'approved' then
    perform 1 from private.account_controls where user_id = application.applicant_id and status = 'active' for share;
    if not found then
      raise exception 'Applicant is restricted' using errcode = '42501';
    end if;
    insert into private.user_roles (user_id, role) values (application.applicant_id, 'trainer') on conflict do nothing;
  elsif p_decision = 'revoked' then
    perform 1 from private.account_controls where user_id = application.applicant_id for update;
    delete from private.user_roles where user_id = application.applicant_id and role = 'trainer';
  end if;
  update public.trainer_applications set status = p_decision, decided_at = now(), decided_by = actor
  where id = p_application;
  insert into private.audit_logs (actor_id, subject_id, action, resource_id, reason)
    values (actor, application.applicant_id, 'trainer_' || p_decision, p_application, btrim(p_reason));
end;
$$;

create function public.admin_members(p_search text default '', p_offset integer default 0)
returns table (user_id uuid, username text, display_name text, status text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.username, p.display_name, c.status
  from public.profiles p join private.account_controls c on c.user_id = p.user_id
  where private.has_role('admin') and (
    strpos(lower(p.username), lower(left(coalesce(p_search, ''), 80))) > 0 or
    strpos(lower(p.display_name), lower(left(coalesce(p_search, ''), 80))) > 0
  )
  order by p.username
  limit 25 offset least(greatest(coalesce(p_offset, 0), 0), 10000);
$$;

create function public.moderate_account(p_subject uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
begin
  if p_subject is null or p_subject = actor then
    raise exception 'Account unavailable' using errcode = '42501';
  end if;
  perform 1 from private.account_controls
    where user_id in (actor, p_subject) order by user_id for update;
  if not private.has_role('admin') then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('active', 'suspended', 'banned')
     or p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then
    raise exception 'Invalid account decision' using errcode = '22023';
  end if;
  update private.account_controls set status = p_status, updated_at = now()
    where user_id = p_subject and status <> 'deletion_pending' and status <> p_status;
  if not found then
    raise exception 'Account unavailable' using errcode = '42501';
  end if;
  insert into private.audit_logs (actor_id, subject_id, action, resource_id, reason)
    values (actor, p_subject, 'account_' || p_status, p_subject, btrim(p_reason));
end;
$$;

revoke execute on function public.get_account(),
  public.complete_onboarding(text, text, text, text, text, text, boolean),
  public.update_profile(text, text, text, text, text, text),
  public.apply_as_trainer(text, text, text, text, text, text),
  public.review_trainer(uuid, text, text), public.admin_members(text, integer),
  public.moderate_account(uuid, text, text) from public, anon, authenticated;

grant execute on function public.get_account(),
  public.complete_onboarding(text, text, text, text, text, text, boolean),
  public.update_profile(text, text, text, text, text, text),
  public.apply_as_trainer(text, text, text, text, text, text),
  public.review_trainer(uuid, text, text), public.admin_members(text, integer),
  public.moderate_account(uuid, text, text) to authenticated;
