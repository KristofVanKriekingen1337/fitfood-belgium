alter table public.profiles
  add column hidden_menu_items text[] not null default '{}',
  add constraint profiles_hidden_menu_items_check check (
    hidden_menu_items <@ array[
      'diary','foods','meals','habits','programs','workouts',
      'exercises','progress','goals','achievements','coaching'
    ]::text[]
  );

create function public.save_hidden_menu_items(p_hidden text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
begin
  perform private.lock_fitness_subject(actor);
  if p_hidden is null or cardinality(p_hidden) > 11 then
    raise exception 'Invalid menu preference' using errcode = '22023';
  end if;
  update public.profiles
  set hidden_menu_items = array(select distinct item from unnest(p_hidden) as entries(item) order by item)
  where user_id = actor;
  if not found then raise exception 'Profile unavailable' using errcode = '42501'; end if;
end;
$$;

revoke execute on function public.save_hidden_menu_items(text[]) from public, anon, authenticated;
grant execute on function public.save_hidden_menu_items(text[]) to authenticated;
