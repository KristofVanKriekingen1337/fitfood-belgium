create function public.my_trainees(p_search text default '', p_offset integer default 0)
returns table (id uuid, username text, display_name text, avatar text)
language sql stable security definer set search_path = '' as $$
  select r.id, p.username, p.display_name, p.avatar
  from public.trainer_relationships r
  join public.profiles p on p.user_id = r.trainee_id
  join private.account_controls c on c.user_id = r.trainee_id and c.status = 'active'
  where r.trainer_id = (select auth.uid()) and r.status = 'accepted' and (select private.has_role('trainer'))
    and strpos(
      regexp_replace(lower(normalize(p.display_name || ' ' || p.username, NFD)), U&'[\0300-\036F]', '', 'g'),
      regexp_replace(lower(normalize(left(ltrim(trim(coalesce(p_search, '')), '@'), 100), NFD)), U&'[\0300-\036F]', '', 'g')
    ) > 0
  order by lower(p.display_name), p.username, r.id
  limit 26 offset greatest(coalesce(p_offset, 0), 0);
$$;
revoke execute on function public.my_trainees(text, integer) from public, anon, authenticated;
grant execute on function public.my_trainees(text, integer) to authenticated;

alter table public.notifications
  add column coaching_video_id uuid references public.coaching_videos(id) on delete cascade,
  drop constraint notifications_event_check,
  add constraint notifications_event_check check (event in (
    'requested','accepted','rejected','disconnected','cancelled','trainer_approved','trainer_rejected',
    'trainer_revoked','trainer_applied','program_assigned','trainer_diary_changed','trainer_targets_changed',
    'coaching_video_requested','coaching_video_replied'
  )),
  add constraint notifications_coaching_video_required check (
    (event in ('coaching_video_requested', 'coaching_video_replied')) = (coaching_video_id is not null)
  );

create index notifications_coaching_video_idx on public.notifications (coaching_video_id)
  where coaching_video_id is not null;

create policy "Video notifications require the current coaching relationship" on public.notifications
  as restrictive for select to authenticated
  using (coaching_video_id is null or exists (
    select 1 from public.coaching_videos v where v.id = coaching_video_id
      and private.active_coaching_participant(v.relationship_id)
  ));

create function private.notify_coaching_video_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  video uuid;
  notification_event text;
begin
  if tg_table_name = 'coaching_videos' then
    video := new.id;
    notification_event := 'coaching_video_requested';
  else
    if new.author_id is distinct from actor then return new; end if;
    video := new.video_id;
    notification_event := 'coaching_video_replied';
  end if;

  insert into public.notifications (owner_id, event, coaching_video_id)
    select case when r.trainee_id = actor then r.trainer_id else r.trainee_id end,
      notification_event, v.id
    from public.coaching_videos v join public.trainer_relationships r on r.id = v.relationship_id
    where v.id = video and private.active_coaching_participant(r.id)
      and (notification_event = 'coaching_video_replied' or r.trainee_id = actor);
  return new;
end;
$$;
revoke execute on function private.notify_coaching_video_activity() from public, anon, authenticated;

create trigger notify_coaching_video_requested after insert on public.coaching_videos
  for each row execute function private.notify_coaching_video_activity();
create trigger notify_coaching_video_replied after insert on public.coaching_video_comments
  for each row execute function private.notify_coaching_video_activity();
