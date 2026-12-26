-- شارلوك وكيان يشيلوا مناصب نفسهم وبعض، والأدمن ثابت للأبد.
create or replace function public.revoke_role(p_user uuid, p_role_key text) returns void
language plpgsql security definer set search_path = public as $$
declare v_role roles%rowtype; v_name text;
begin
  if not has_permission('settings.manage') and not is_protected_admin(auth.uid()) then
    raise exception 'forbidden';
  end if;
  select * into v_role from roles where key = p_role_key;
  if not found then raise exception 'role_not_found'; end if;
  if v_role.key in ('founder', 'president') then raise exception 'founder_protected'; end if;
  if is_protected_admin(p_user) and v_role.key = 'admin' then
    raise exception 'founder_protected';
  end if;
  if is_protected_admin(p_user) and not is_protected_admin(auth.uid()) then
    raise exception 'founder_protected';
  end if;
  if v_role.level <= role_level_of(auth.uid()) and not is_protected_admin(auth.uid()) then
    raise exception 'insufficient_authority';
  end if;
  delete from user_roles where user_id = p_user and role_id = v_role.id;
  select username into v_name from profiles where id = p_user;
  if not exists (select 1 from user_roles where user_id = p_user)
     and not exists (select 1 from guild_positions where holder_name = v_name) then
    update profiles set rank_id = (select id from rank_definitions where level = 1)
    where id = p_user;
  end if;
  perform log_audit('role_revoked', 'user', p_user::text, jsonb_build_object('role', p_role_key));
end $$;
grant execute on function public.revoke_role(uuid, text) to authenticated;

-- منح منصب للمحميين من المحميين بس، من غير ما يمس المؤسس والأدمن.
create or replace function public.grant_role(p_user uuid, p_role_key text) returns void
language plpgsql security definer set search_path = public as $$
declare v_role roles%rowtype;
begin
  if not has_permission('settings.manage') and not is_protected_admin(auth.uid()) then
    raise exception 'forbidden';
  end if;
  select * into v_role from roles where key = p_role_key;
  if not found then raise exception 'role_not_found'; end if;
  if v_role.key in ('founder', 'president') then raise exception 'founder_role_not_grantable'; end if;
  if is_protected_admin(p_user) and not is_protected_admin(auth.uid()) then
    raise exception 'founder_protected';
  end if;
  if v_role.level <= role_level_of(auth.uid()) and not is_protected_admin(auth.uid()) then
    raise exception 'insufficient_authority';
  end if;
  if p_user = auth.uid() and not is_protected_admin(auth.uid()) then
    raise exception 'cannot_modify_self';
  end if;
  delete from user_roles
  where user_id = p_user
    and not (is_protected_admin(p_user)
      and role_id in (select id from roles where key in ('founder', 'president', 'admin')));
  insert into user_roles (user_id, role_id, granted_by)
  values (p_user, v_role.id, auth.uid())
  on conflict (user_id, role_id) do nothing;
  perform log_audit('role_granted', 'user', p_user::text, jsonb_build_object('role', p_role_key));
  perform push_notification(p_user, 'role_granted', jsonb_build_object('role', p_role_key));
end $$;
grant execute on function public.grant_role(uuid, text) to authenticated;


-- المؤسس رتبة تحت المبرمج ونائبه: تتاخد وتتشال، ومش خالدة.
insert into public.roles (key, name_en, name_ar, level, is_system) values
  ('kingdom_founder', 'Founder', 'المؤسس', 2, true)
on conflict (key) do update set name_ar = 'المؤسس', name_en = 'Founder', level = 2;
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key from public.roles r cross join public.permissions p
where r.key = 'kingdom_founder'
on conflict do nothing;
