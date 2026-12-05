create function public.add_coaching_measurement(
  p_relation uuid, p_measured_on date, p_metric text, p_quantity numeric
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  subject uuid;
  saved uuid;
begin
  select trainee_id into subject from public.trainer_relationships
    where id = p_relation and trainer_id = actor and status = 'accepted';
  if not found then raise exception 'Relationship unavailable' using errcode = '42501'; end if;
  perform private.lock_fitness_subject(subject);
  if not private.coaching_access(subject, p_relation) then
    raise exception 'Relationship unavailable' using errcode = '42501';
  end if;
  if p_measured_on is null or not isfinite(p_measured_on) or p_measured_on > (
    select (now() at time zone p.timezone)::date from public.profiles p where p.user_id = subject
  ) then raise exception 'Invalid measurement date' using errcode = '22023'; end if;

  insert into public.body_measurements (owner_id, measured_on, metric, quantity)
    values (subject, p_measured_on, p_metric, p_quantity) returning id into saved;
  insert into private.audit_logs (actor_id, subject_id, action, resource_id)
    values (actor, subject, 'trainer_measurement_added', saved);
  return saved;
end;
$$;

revoke execute on function public.add_coaching_measurement(uuid, date, text, numeric)
  from public, anon, authenticated;
grant execute on function public.add_coaching_measurement(uuid, date, text, numeric)
  to authenticated;
