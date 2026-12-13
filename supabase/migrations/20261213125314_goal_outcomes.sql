-- Existing goals, including manual archives, have no recorded outcome.
alter table public.goals
  add column reward text check (char_length(reward) between 1 and 250 and reward ~ '[^[:space:]]'),
  add column outcome text check (outcome in ('completed', 'failed')),
  add constraint goal_outcome_requires_archive check (outcome is null or archived);

grant insert (reward), update (reward, outcome) on public.goals to authenticated;

-- An older client can still restore with just archived=false. A second
-- concurrent decision cannot overwrite the first without reopening the goal.
create function private.guard_goal_outcome() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.archived and not new.archived then
    new.outcome := null;
  elsif old.archived and new.outcome is distinct from old.outcome then
    raise exception 'Restore the goal before changing its outcome' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_goal_outcome() from public, anon, authenticated;

create trigger guard_goal_outcome before update of archived, outcome on public.goals
for each row execute function private.guard_goal_outcome();
