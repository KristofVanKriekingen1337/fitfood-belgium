create function public.active_deletion_session(p_user uuid, p_session uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.sessions s where s.id = p_session and s.user_id = p_user
    and (s.not_after is null or s.not_after > now()));
$$;
revoke execute on function public.active_deletion_session(uuid, uuid) from public, anon, authenticated;
grant execute on function public.active_deletion_session(uuid, uuid) to service_role;

create function private.audit_deleted_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.account_controls where user_id = old.id) then
    insert into private.audit_logs (action) values ('account_deleted');
  end if;
  return old;
end;
$$;
revoke execute on function private.audit_deleted_account() from public, anon, authenticated;
create trigger audit_deleted_account before delete on auth.users
  for each row execute function private.audit_deleted_account();
