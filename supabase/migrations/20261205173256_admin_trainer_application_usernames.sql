create function public.admin_trainer_applications(p_offset integer default 0)
returns table (
  id uuid, applicant_id uuid, applicant_username text, biography text,
  specialties text, qualifications text, experience text, motivation text,
  website_url text, status text, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select a.id, a.applicant_id, p.username, a.biography, a.specialties, a.qualifications,
         a.experience, a.motivation, a.website_url, a.status, a.created_at
  from public.trainer_applications a
  left join public.profiles p on p.user_id = a.applicant_id
  where (select private.has_role('admin'))
  order by a.created_at desc, a.id
  limit 25 offset least(greatest(coalesce(p_offset, 0), 0), 10000);
$$;

revoke execute on function public.admin_trainer_applications(integer) from public, anon, authenticated;
grant execute on function public.admin_trainer_applications(integer) to authenticated;
