create function private.active_coaching_participant(p_relationship uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.account_active() and exists (
    select 1 from public.trainer_relationships r
    join private.account_controls c on c.user_id = r.trainee_id and c.status = 'active'
    where r.id = p_relationship and r.status = 'accepted'
      and (select auth.uid()) in (r.trainee_id, r.trainer_id)
      and private.active_trainer(r.trainer_id)
  );
$$;
revoke execute on function private.active_coaching_participant(uuid) from public, anon, authenticated;
grant execute on function private.active_coaching_participant(uuid) to authenticated;

create table public.trainee_coaching_info (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  allergies text not null default '' check (char_length(allergies) <= 1000),
  notes text not null default '' check (char_length(notes) <= 3000)
);

create table public.trainee_coaching_info_shares (
  relationship_id uuid primary key references public.trainer_relationships(id) on delete cascade
);

create table public.coaching_videos (
  id uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.trainer_relationships(id) on delete cascade,
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  recorded_on date not null check (recorded_on between '0001-01-01' and '9999-12-31'),
  caption text not null default '' check (char_length(caption) <= 2000),
  created_at timestamptz not null default now()
);
create index coaching_videos_relationship_idx on public.coaching_videos (relationship_id, recorded_on desc, created_at desc, id);

create table public.coaching_video_comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.coaching_videos(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(body) <= 2000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index coaching_video_comments_video_idx on public.coaching_video_comments (video_id, created_at, id);
create index coaching_video_comments_author_idx on public.coaching_video_comments (author_id);

alter table public.trainee_coaching_info enable row level security;
alter table public.trainee_coaching_info_shares enable row level security;
alter table public.coaching_videos enable row level security;
alter table public.coaching_video_comments enable row level security;

revoke all on public.trainee_coaching_info, public.trainee_coaching_info_shares,
  public.coaching_videos, public.coaching_video_comments from public, anon, authenticated;
grant select, insert (owner_id, allergies, notes), update (owner_id, allergies, notes) on public.trainee_coaching_info to authenticated;
grant select, insert (relationship_id), delete on public.trainee_coaching_info_shares to authenticated;
grant select, insert (relationship_id, youtube_id, recorded_on, caption), delete on public.coaching_videos to authenticated;
grant select, insert (video_id, body) on public.coaching_video_comments to authenticated;

create policy "Trainees manage their coaching info" on public.trainee_coaching_info for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.account_active()))
  with check (owner_id = (select auth.uid()) and (select private.account_active()));

create policy "Trainers read coaching info explicitly shared with them" on public.trainee_coaching_info for select to authenticated
  using (exists (
    select 1 from public.trainee_coaching_info_shares s
    join public.trainer_relationships r on r.id = s.relationship_id
    where r.trainee_id = owner_id and r.trainer_id = (select auth.uid())
      and private.active_coaching_participant(r.id)
  ));

create policy "Coaching info shares are visible to their participants" on public.trainee_coaching_info_shares for select to authenticated
  using (exists (
    select 1 from public.trainer_relationships r where r.id = relationship_id
      and (r.trainee_id = (select auth.uid()) or private.active_coaching_participant(r.id))
  ));

create policy "Trainees can share coaching info with an active trainer" on public.trainee_coaching_info_shares for insert to authenticated
  with check (private.active_coaching_participant(relationship_id) and exists (
    select 1 from public.trainer_relationships r where r.id = relationship_id and r.trainee_id = (select auth.uid())
  ));

create policy "Trainees can withdraw their coaching info shares" on public.trainee_coaching_info_shares for delete to authenticated
  using (exists (
    select 1 from public.trainer_relationships r where r.id = relationship_id and r.trainee_id = (select auth.uid())
  ));

create policy "Coaching videos are visible to their participants" on public.coaching_videos for select to authenticated
  using (exists (
    select 1 from public.trainer_relationships r where r.id = relationship_id
      and (r.trainee_id = (select auth.uid()) or private.active_coaching_participant(r.id))
  ));

create policy "Trainees can send videos to an active trainer" on public.coaching_videos for insert to authenticated
  with check (private.active_coaching_participant(relationship_id) and exists (
    select 1 from public.trainer_relationships r where r.id = relationship_id and r.trainee_id = (select auth.uid())
  ));

create policy "Trainees can remove their video threads" on public.coaching_videos for delete to authenticated
  using (exists (
    select 1 from public.trainer_relationships r where r.id = relationship_id and r.trainee_id = (select auth.uid())
  ));

create policy "Video comments follow video visibility" on public.coaching_video_comments for select to authenticated
  using (exists (select 1 from public.coaching_videos v where v.id = video_id));

create policy "Active video participants can reply as themselves" on public.coaching_video_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and exists (
    select 1 from public.coaching_videos v where v.id = video_id and private.active_coaching_participant(v.relationship_id)
  ));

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
    'coaching_info', (select to_jsonb(i) from public.trainee_coaching_info i where i.owner_id = u.id),
    'coaching_info_shares', coalesce((select jsonb_agg(to_jsonb(s) order by s.relationship_id)
      from public.trainee_coaching_info_shares s join public.trainer_relationships r on r.id = s.relationship_id
      where r.trainee_id = u.id), '[]'::jsonb),
    'coaching_videos', coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at, v.id)
      from public.coaching_videos v join public.trainer_relationships r on r.id = v.relationship_id
      where r.trainee_id = u.id), '[]'::jsonb),
    'coaching_video_comments', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at, c.id)
      from public.coaching_video_comments c where c.author_id = u.id), '[]'::jsonb),
    'coaching_relationships', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.trainer_relationships r where u.id in (r.trainee_id, r.trainer_id)), '[]'::jsonb)
  ) from requester u;
$$;
