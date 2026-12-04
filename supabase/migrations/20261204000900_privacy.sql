create function public.export_my_data() returns jsonb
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

create function public.my_account_activity()
returns table (id uuid, action text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, a.action, a.created_at from private.audit_logs a
  where private.account_active() and a.subject_id = (select auth.uid())
  order by a.created_at desc, a.id limit 100;
$$;

create function public.admin_statistics() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'users', (select count(*) from auth.users),
    'active', (select count(*) from private.account_controls where status = 'active'),
    'trainers', (select count(*) from private.user_roles where role = 'trainer' and private.active_trainer(user_id)),
    'relationships', (select count(*) from public.trainer_relationships where status = 'accepted' and private.active_trainer(trainer_id)),
    'foods', (select count(*) from public.foods where archived_at is null),
    'workouts', (select count(*) from public.workouts where status = 'completed')
  ) where private.has_role('admin');
$$;

revoke execute on function public.export_my_data(), public.my_account_activity(), public.admin_statistics() from public, anon, authenticated;
grant execute on function public.export_my_data(), public.my_account_activity(), public.admin_statistics() to authenticated;
