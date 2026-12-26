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
