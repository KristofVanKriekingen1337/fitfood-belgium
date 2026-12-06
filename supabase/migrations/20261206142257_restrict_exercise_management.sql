create or replace function public.save_exercise(p_id uuid, p_data jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  input public.exercises;
  saved uuid;
begin
  perform 1 from private.account_controls where user_id = actor and status = 'active' for share;
  if not found or not (private.has_role('admin') or private.has_role('trainer')) then
    raise exception 'Trainer or administrator required' using errcode = '42501';
  end if;

  input := jsonb_populate_record(null::public.exercises, p_data);
  if p_id is null then
    insert into public.exercises (owner_id, name_en, name_nl, category, muscle_groups, equipment, instructions, fields, rest_seconds)
    values (case when p_data->>'global' = 'true' then null else actor end,
      btrim(input.name_en), nullif(btrim(input.name_nl), ''), btrim(input.category), coalesce(input.muscle_groups, '{}'),
      coalesce(input.equipment, '{}'), nullif(btrim(input.instructions), ''), input.fields, input.rest_seconds)
    returning id into saved;
  else
    update public.exercises set name_en = btrim(input.name_en), name_nl = nullif(btrim(input.name_nl), ''),
      category = btrim(input.category), muscle_groups = coalesce(input.muscle_groups, '{}'),
      equipment = coalesce(input.equipment, '{}'), instructions = nullif(btrim(input.instructions), ''),
      fields = input.fields, rest_seconds = input.rest_seconds, archived_at = case when p_data->>'archive' = 'true' then now() else null end
    where id = p_id and archived_at is null and (owner_id = actor or owner_id is null)
    returning id into saved;
    if not found then raise exception 'Exercise unavailable' using errcode = '42501'; end if;
  end if;
  return saved;
end;
$$;
