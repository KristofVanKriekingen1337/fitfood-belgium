-- Messages have one recipient, the other participant in the accepted relationship.
create table public.coaching_messages (
  id bigint generated always as identity primary key,
  relationship_id uuid not null references public.trainer_relationships(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null,
  attachment_digest bytea not null,
  body text not null check (char_length(body) <= 2000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (author_id, client_id)
);
create index coaching_messages_thread on public.coaching_messages (relationship_id, id desc);
create index coaching_messages_unread on public.coaching_messages (relationship_id,author_id) where read_at is null;
alter table public.coaching_messages enable row level security;
revoke all on public.coaching_messages from public, anon, authenticated;
grant select on public.coaching_messages to authenticated;
create policy "Current participants read chat" on public.coaching_messages for select to authenticated
  using (private.active_coaching_participant(relationship_id));

-- Null authors on historical videos denote the trainee. New authors are server-assigned.
alter table public.coaching_videos
  add column author_id uuid references auth.users(id) on delete cascade,
  add column title text not null default '' check (char_length(title) <= 120),
  add column message_id bigint references public.coaching_messages(id) on delete cascade;
alter table public.coaching_videos alter column author_id set default auth.uid();
alter policy "Trainees can remove their video threads" on public.coaching_videos
  using ((author_id is null or author_id = (select auth.uid())) and exists (
    select 1 from public.trainer_relationships r where r.id = relationship_id and r.trainee_id = (select auth.uid())
  ));
create index coaching_videos_author on public.coaching_videos(author_id);
create index coaching_videos_message on public.coaching_videos(message_id);
create index coaching_videos_recent on public.coaching_videos(relationship_id,created_at desc);

create function public.send_coaching_message(
  p_relation uuid, p_client uuid, p_body text, p_videos text[] default '{}',
  p_recorded date default null, p_title text default ''
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  rel public.trainer_relationships;
  sent bigint;
  clip text;
  thread uuid;
  fingerprint bytea;
begin
  select * into rel from public.trainer_relationships
    where id=p_relation and actor in (trainer_id,trainee_id) for share;
  if not found or not private.active_coaching_participant(p_relation) then
    raise exception 'Inactive connection' using errcode='42501';
  end if;
  if cardinality(p_videos)>5 or char_length(p_title)>120 then
    raise exception 'Invalid video details' using errcode='22023';
  end if;
  fingerprint := sha256(convert_to(jsonb_build_array(p_videos,p_title,p_recorded)::text,'UTF8'));
  insert into public.coaching_messages(relationship_id,author_id,client_id,body,attachment_digest)
    values(p_relation,actor,p_client,btrim(p_body),fingerprint)
    on conflict(author_id,client_id) do nothing returning id into sent;
  if sent is null then
    select id into sent from public.coaching_messages
      where author_id=actor and client_id=p_client and relationship_id=p_relation and body=btrim(p_body) and attachment_digest=fingerprint;
    if not found then raise exception 'Conflicting retry' using errcode='22023'; end if;
    return sent;
  end if;
  insert into private.audit_logs(actor_id,subject_id,action,resource_id)
    values(actor,actor,'coaching_message_sent',p_relation);
  foreach clip in array p_videos loop
    insert into public.coaching_videos(relationship_id,author_id,message_id,youtube_id,recorded_on,title,caption)
      values(p_relation,actor,sent,clip,coalesce(p_recorded,current_date),btrim(p_title),
        case when p_recorded is null or btrim(p_body) = 'https://youtu.be/' || clip then '' else btrim(p_body) end)
      returning id into thread;
    -- The existing insert trigger already notifies the trainer of trainee videos.
    if actor=rel.trainer_id then
      insert into public.notifications(owner_id,event,coaching_video_id)
        values(rel.trainee_id,'coaching_video_requested',thread);
    end if;
  end loop;
  return sent;
end;
$$;

create function public.read_coaching_messages(p_relation uuid,p_ids bigint[])
returns void language sql security definer set search_path='' as $$
  update public.coaching_messages set read_at=now()
    where relationship_id=p_relation and private.active_coaching_participant(p_relation)
      and author_id<>auth.uid() and read_at is null and id=any(p_ids);
$$;

create function public.unread_coaching_messages()
returns table(relationship_id uuid, unread bigint)
language sql stable security invoker set search_path='' as $$
  select m.relationship_id,count(*) from public.coaching_messages m
  where m.author_id<>auth.uid() and m.read_at is null group by m.relationship_id;
$$;

create function public.coach_cards(p_ids uuid[])
returns table(trainer_id uuid, specialties text)
language sql stable security definer set search_path='' as $$
  select a.applicant_id,a.specialties from public.trainer_applications a
  where private.account_active() and a.status='approved' and private.active_trainer(a.applicant_id)
    and a.applicant_id=any(p_ids) limit 24;
$$;

revoke execute on function public.send_coaching_message(uuid,uuid,text,text[],date,text),
 public.read_coaching_messages(uuid,bigint[]), public.unread_coaching_messages(), public.coach_cards(uuid[])
 from public, anon, authenticated;
grant execute on function public.send_coaching_message(uuid,uuid,text,text[],date,text),
 public.read_coaching_messages(uuid,bigint[]), public.unread_coaching_messages(), public.coach_cards(uuid[])
 to authenticated;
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
      where coalesce(v.author_id,r.trainee_id) = u.id), '[]'::jsonb),
    'coaching_video_comments', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at, c.id)
      from public.coaching_video_comments c where c.author_id = u.id), '[]'::jsonb),
    'coaching_messages', coalesce((select jsonb_agg(to_jsonb(m) - 'read_at' - 'attachment_digest' order by m.id) from public.coaching_messages m where m.author_id=u.id), '[]'::jsonb),
    'coaching_relationships', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.trainer_relationships r where u.id in (r.trainee_id, r.trainer_id)), '[]'::jsonb)
  ) from requester u;
$$;
