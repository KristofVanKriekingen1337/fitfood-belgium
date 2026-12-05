alter table public.goals
  alter column kind drop not null,
  alter column target drop not null,
  alter column manual_progress drop not null,
  add constraint goals_details_by_tracking_check check (
    (kind is null and target is null and deadline is not null
      and description is not null and char_length(btrim(description)) > 0) or
    (kind is not null and target is not null and manual_progress is not null)
  );
