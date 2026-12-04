create table public.trainer_relationships (
  id uuid primary key default gen_random_uuid(),
  trainee_id uuid not null references auth.users(id) on delete cascade,
  trainer_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','rejected','disconnected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (trainee_id <> trainer_id)
);
create unique index trainer_relationships_live_idx on public.trainer_relationships (trainer_id, trainee_id)
  where status in ('pending','accepted');
create index trainer_relationships_trainee_idx on public.trainer_relationships (trainee_id, updated_at desc);
alter table public.trainer_relationships enable row level security;
revoke all on public.trainer_relationships from public, anon, authenticated;
grant select on public.trainer_relationships to authenticated;
create policy "Read own coaching relationships" on public.trainer_relationships for select to authenticated
  using ((select private.account_active()) and (select auth.uid()) in (trainee_id, trainer_id));

create table private.trainer_relationship_history (
  id uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.trainer_relationships(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  previous_status text,
  status text not null,
  created_at timestamptz not null default now()
);
alter table private.trainer_relationship_history enable row level security;
revoke all on private.trainer_relationship_history from public, anon, authenticated;

create function private.active_trainer(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.account_controls c join private.user_roles r on r.user_id = c.user_id
    where c.user_id = p_user and c.status = 'active' and r.role = 'trainer');
$$;
create function private.coaching_access(p_subject uuid, p_relation uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role('trainer') and exists (
    select 1 from public.trainer_relationships r join private.account_controls c on c.user_id = r.trainee_id
    where r.trainer_id = (select auth.uid()) and r.trainee_id = p_subject and r.status = 'accepted'
      and c.status = 'active' and (p_relation is null or r.id = p_relation)
  );
$$;
revoke execute on function private.active_trainer(uuid), private.coaching_access(uuid, uuid) from public, anon, authenticated;
grant execute on function private.coaching_access(uuid, uuid) to authenticated;

create or replace function private.lock_fitness_subject(p_subject uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
begin
  perform 1 from private.account_controls where user_id in (p_subject, actor) order by user_id for share;
  if not private.account_active() then raise exception 'Account is restricted' using errcode = '42501'; end if;
  if p_subject is distinct from actor then
    perform 1 from public.trainer_relationships where trainee_id = p_subject and trainer_id = actor and status = 'accepted' for share;
    if not found or not private.coaching_access(p_subject) then raise exception 'Fitness data is unavailable' using errcode = '42501'; end if;
  end if;
end;
$$;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  event text not null check (event in ('requested','accepted','rejected','disconnected','trainer_approved','trainer_rejected','trainer_revoked','trainer_applied')),
  related_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_owner_time_idx on public.notifications (owner_id, created_at desc, id);
alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select, update (read_at), delete on public.notifications to authenticated;
create policy "Manage own notifications" on public.notifications for all to authenticated
  using ((select private.account_active()) and owner_id = (select auth.uid()))
  with check ((select private.account_active()) and owner_id = (select auth.uid()));

create function private.notify_trainer_application() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' then
    insert into public.notifications (owner_id, event)
      select c.user_id, 'trainer_applied' from private.user_roles r
      join private.account_controls c on c.user_id = r.user_id
      where r.role = 'admin' and c.status = 'active';
  else
    insert into public.notifications (owner_id, event) values (new.applicant_id, 'trainer_' || new.status);
  end if;
  return new;
end;
$$;
revoke execute on function private.notify_trainer_application() from public, anon, authenticated;
create trigger notify_trainer_application after insert or update of status on public.trainer_applications
  for each row execute function private.notify_trainer_application();

create function public.trainer_directory(p_search text default '', p_offset integer default 0)
returns table (user_id uuid, username text, display_name text, avatar text, biography text, specialties text, website_url text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.username, p.display_name, p.avatar, a.biography, a.specialties, a.website_url
  from public.profiles p join public.trainer_applications a on a.applicant_id = p.user_id and a.status = 'approved'
  where private.account_active() and p.user_id <> (select auth.uid()) and private.active_trainer(p.user_id)
    and (strpos(lower(p.display_name || ' ' || p.username || ' ' || a.specialties), lower(left(coalesce(p_search, ''), 100))) > 0)
  order by p.display_name, p.user_id limit 24 offset least(greatest(coalesce(p_offset, 0), 0), 10000);
$$;

create function public.coaching_connections()
returns table (id uuid, trainer_id uuid, trainee_id uuid, status text, username text, display_name text, avatar text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.trainer_id, r.trainee_id, r.status, p.username, p.display_name, p.avatar, r.updated_at
  from public.trainer_relationships r
  join public.profiles p on p.user_id = case when r.trainer_id = (select auth.uid()) then r.trainee_id else r.trainer_id end
  where private.account_active() and (select auth.uid()) in (r.trainer_id, r.trainee_id)
  order by case when r.status in ('pending','accepted') then 0 else 1 end, r.updated_at desc, r.id limit 250;
$$;

create function public.request_coaching(p_trainer uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  relation_id uuid;
begin
  perform 1 from private.account_controls where user_id in (actor, p_trainer) order by user_id for share;
  if actor is null or actor is not distinct from p_trainer or not private.account_active() or not private.active_trainer(p_trainer) then
    raise exception 'Trainer unavailable' using errcode = '42501';
  end if;
  insert into public.trainer_relationships (trainee_id, trainer_id) values (actor, p_trainer)
    on conflict (trainer_id, trainee_id) where status in ('pending','accepted') do nothing returning id into relation_id;
  if relation_id is null then
    select id into relation_id from public.trainer_relationships
      where trainee_id = actor and trainer_id = p_trainer and status in ('pending','accepted');
    return relation_id;
  end if;
  insert into private.trainer_relationship_history (relationship_id, actor_id, status)
    values (relation_id, actor, 'pending');
  insert into private.audit_logs (actor_id, subject_id, action, resource_id)
    values (actor, actor, 'coaching_requested', relation_id);
  insert into public.notifications (owner_id, event, related_id)
    values (p_trainer, 'requested', relation_id);
  return relation_id;
end;
$$;

create function public.change_coaching(p_relation uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  relation public.trainer_relationships;
begin
  select * into relation from public.trainer_relationships where id = p_relation and actor in (trainer_id, trainee_id);
  if not found then raise exception 'Relationship unavailable' using errcode = '42501'; end if;
  perform 1 from private.account_controls where user_id in (relation.trainer_id, relation.trainee_id) order by user_id for share;
  select * into relation from public.trainer_relationships where id = p_relation for update;
  if not found or not private.account_active() or p_status is null or not (
    (p_status in ('accepted','rejected') and relation.status = 'pending' and relation.trainer_id = actor
      and private.active_trainer(actor) and exists (select 1 from private.account_controls where user_id = relation.trainee_id and status = 'active'))
    or (p_status = 'disconnected' and relation.status in ('pending','accepted'))
  ) then raise exception 'Relationship transition unavailable' using errcode = '42501'; end if;
  update public.trainer_relationships set status = p_status, updated_at = now() where id = p_relation;
  insert into private.trainer_relationship_history (relationship_id, actor_id, previous_status, status)
    values (p_relation, actor, relation.status, p_status);
  insert into private.audit_logs (actor_id, subject_id, action, resource_id)
    values (actor, relation.trainee_id, 'coaching_' || p_status, p_relation);
  insert into public.notifications (owner_id, event, related_id)
    values (case when actor = relation.trainer_id then relation.trainee_id else relation.trainer_id end, p_status,
      case when p_status = 'accepted' then p_relation else null end);
end;
$$;

create function public.coaching_profile(p_relation uuid)
returns table (user_id uuid, username text, display_name text, avatar text, language text, timezone text, units text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.username, p.display_name, p.avatar, p.language, p.timezone, p.units
  from public.trainer_relationships r join public.profiles p on p.user_id = r.trainee_id
  where r.id = p_relation and private.coaching_access(r.trainee_id, p_relation);
$$;

create policy "Accepted trainers read trainee diary" on public.diary_entries for select to authenticated
  using (private.coaching_access(owner_id));
create policy "Accepted trainers read trainee meals" on public.meals for select to authenticated
  using (private.coaching_access(owner_id));
create policy "Accepted trainers read trainee water" on public.water_entries for select to authenticated
  using (private.coaching_access(owner_id));
create policy "Accepted trainers read trainee targets" on public.nutrition_targets for select to authenticated
  using (private.coaching_access(owner_id));
create policy "Accepted trainers read trainee workouts" on public.workouts for select to authenticated
  using (private.coaching_access(owner_id));
create policy "Accepted trainers read trainee programs" on public.training_programs for select to authenticated
  using (private.coaching_access(owner_id));
create policy "Accepted trainers read trainee exercises" on public.exercises for select to authenticated
  using (private.coaching_access(owner_id));
create policy "Accepted trainers read trainee habits" on public.habits for select to authenticated
  using (private.coaching_access(owner_id));
create policy "Accepted trainers read trainee completions" on public.habit_completions for select to authenticated
  using (exists (select 1 from public.habits h where h.id = habit_id and private.coaching_access(h.owner_id)));

create table public.private_coaching_notes (
  id uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.trainer_relationships(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index private_coaching_notes_relation_idx on public.private_coaching_notes (relationship_id, created_at desc);
alter table public.private_coaching_notes enable row level security;
revoke all on public.private_coaching_notes from public, anon, authenticated;
grant select, insert (relationship_id, body), update (body), delete on public.private_coaching_notes to authenticated;
create policy "Only the assigned author can access private notes" on public.private_coaching_notes for all to authenticated
  using (author_id = (select auth.uid()) and exists (
    select 1 from public.trainer_relationships r where r.id = relationship_id and private.coaching_access(r.trainee_id, r.id)
  ))
  with check (author_id = (select auth.uid()) and exists (
    select 1 from public.trainer_relationships r where r.id = relationship_id and private.coaching_access(r.trainee_id, r.id)
  ));

revoke execute on function public.trainer_directory(text, integer), public.coaching_connections(),
  public.request_coaching(uuid), public.change_coaching(uuid, text), public.coaching_profile(uuid) from public, anon, authenticated;
grant execute on function public.trainer_directory(text, integer), public.coaching_connections(),
  public.request_coaching(uuid), public.change_coaching(uuid, text), public.coaching_profile(uuid) to authenticated;
