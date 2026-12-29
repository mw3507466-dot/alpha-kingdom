-- شارلوك يرجع إدارة كاملة زي ما كان.
do $$
declare v_id uuid;
begin
  select id into v_id from public.profiles where username = 'شارلوك' limit 1;
  if v_id is null then raise exception 'charlock_not_found'; end if;
  insert into public.protected_admins (user_id) values (v_id)
  on conflict do nothing;
  insert into public.user_roles (user_id, role_id, granted_by)
  select v_id, r.id, v_id from public.roles r where r.key in ('founder', 'admin')
  on conflict do nothing;
end $$;
