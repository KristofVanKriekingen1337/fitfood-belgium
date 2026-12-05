create table public.diary_day_tags (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  logged_on date not null check (isfinite(logged_on)),
  tag text not null check (tag in ('sick', 'cheat_day', 'work_event', 'other')),
  primary key (owner_id, logged_on, tag)
);

alter table public.diary_day_tags enable row level security;
revoke all on public.diary_day_tags from public, anon, authenticated;
grant select, delete on public.diary_day_tags to authenticated;
grant insert (logged_on, tag) on public.diary_day_tags to authenticated;

create policy "Manage own diary day tags" on public.diary_day_tags
  for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.account_active()))
  with check (owner_id = (select auth.uid()) and (select private.account_active()));

create or replace function public.export_my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  with requester as (
    select id, email, created_at from auth.users
    where id = (select auth.uid()) and email_confirmed_at is not null
      and exists (select 1 from private.account_controls where user_id = (select auth.uid()) and status <> 'deletion_pending')
  )
  select jsonb_build_object(
    'exported_at', now(),
    'account', to_jsonb(u),
    'preferences', (select to_jsonb(p) from public.profiles p where p.user_id = u.id),
    'age_attestation', (select c.adult_attested_at from private.account_controls c where c.user_id = u.id),
    'roles', coalesce((select jsonb_agg(r.role order by r.role) from private.user_roles r where r.user_id = u.id), '[]'::jsonb),
    'foods', coalesce((select jsonb_agg(to_jsonb(f) - 'search_terms' order by f.created_at) from public.foods f where f.creator_id = u.id), '[]'::jsonb),
    'meals', coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at) from public.meals m where m.owner_id = u.id), '[]'::jsonb),
    'diary', coalesce((select jsonb_agg(to_jsonb(e) order by e.logged_on, e.logged_time, e.id) from public.diary_entries e where e.owner_id = u.id), '[]'::jsonb),
    'diary_day_tags', coalesce((select jsonb_agg(to_jsonb(t) order by t.logged_on, t.tag) from public.diary_day_tags t where t.owner_id = u.id), '[]'::jsonb),
    'water', coalesce((select jsonb_agg(to_jsonb(w) order by w.created_at) from public.water_entries w where w.owner_id = u.id), '[]'::jsonb),
    'targets', coalesce((select jsonb_agg(to_jsonb(t) order by t.revision) from public.nutrition_targets t where t.owner_id = u.id), '[]'::jsonb),
    'habits', coalesce((select jsonb_agg(to_jsonb(h) order by h.position) from public.habits h where h.owner_id = u.id), '[]'::jsonb),
    'habit_completions', coalesce((select jsonb_agg(to_jsonb(c) order by c.completed_on) from public.habit_completions c join public.habits h on h.id = c.habit_id where h.owner_id = u.id), '[]'::jsonb),
    'exercises', coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at) from public.exercises e where e.owner_id = u.id), '[]'::jsonb),
    'programs', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at) from public.training_programs p where p.owner_id = u.id), '[]'::jsonb),
    'workouts', coalesce((select jsonb_agg(to_jsonb(w) order by w.workout_day, w.started_at) from public.workouts w where w.owner_id = u.id), '[]'::jsonb),
    'measurements', coalesce((select jsonb_agg(to_jsonb(b) order by b.measured_on, b.created_at) from public.body_measurements b where b.owner_id = u.id), '[]'::jsonb),
    'goals', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from public.goals g where g.owner_id = u.id), '[]'::jsonb),
    'achievements', coalesce((select jsonb_agg(to_jsonb(a) order by a.awarded_at) from private.earned_achievements a where a.owner_id = u.id), '[]'::jsonb),
    'coaching_relationships', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.trainer_relationships r where u.id in (r.trainee_id, r.trainer_id)), '[]'::jsonb)
  ) from requester u;
$$;
