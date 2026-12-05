alter table public.trainer_relationships
  drop constraint trainer_relationships_status_check,
  add constraint trainer_relationships_status_check
    check (status in ('pending','accepted','rejected','disconnected','cancelled'));

alter table public.notifications
  drop constraint notifications_event_check,
  add constraint notifications_event_check check (event in (
    'requested','accepted','rejected','disconnected','cancelled','trainer_approved','trainer_rejected',
    'trainer_revoked','trainer_applied','program_assigned','trainer_diary_changed','trainer_targets_changed'
  ));

create or replace function public.change_coaching(p_relation uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  relation public.trainer_relationships;
begin
  select * into relation from public.trainer_relationships where id = p_relation and actor in (trainer_id, trainee_id);
  if not found then raise exception 'Relationship unavailable' using errcode = '42501'; end if;
  perform 1 from private.account_controls where user_id in (relation.trainer_id, relation.trainee_id) order by user_id for share;
  select * into relation from public.trainer_relationships where id = p_relation for update;
  if not found or not private.account_active() or p_status is null then
    raise exception 'Relationship transition unavailable' using errcode = '42501';
  end if;
  if p_status = 'cancelled' and relation.trainee_id = actor and relation.status = 'cancelled' then
    return;
  end if;
  if not (
    (p_status in ('accepted','rejected') and relation.status = 'pending' and relation.trainer_id = actor
      and private.active_trainer(actor) and exists (select 1 from private.account_controls where user_id = relation.trainee_id and status = 'active'))
    or (p_status = 'disconnected' and relation.status in ('pending','accepted'))
    or (p_status = 'cancelled' and relation.status = 'pending' and relation.trainee_id = actor)
  ) then raise exception 'Relationship transition unavailable' using errcode = '42501'; end if;
  update public.trainer_relationships set status = p_status, updated_at = now() where id = p_relation;
  insert into private.trainer_relationship_history (relationship_id, actor_id, previous_status, status)
    values (p_relation, actor, relation.status, p_status);
  insert into private.audit_logs (actor_id, subject_id, action, resource_id)
    values (actor, relation.trainee_id, 'coaching_' || p_status, p_relation);
  if p_status = 'cancelled' then
    update public.notifications set event = 'cancelled'
      where owner_id = relation.trainer_id and event = 'requested' and related_id = p_relation;
  else
    insert into public.notifications (owner_id, event, related_id)
      values (case when actor = relation.trainer_id then relation.trainee_id else relation.trainer_id end, p_status,
        case when p_status = 'accepted' then p_relation else null end);
  end if;
end;
$$;
