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

-- مقعد المؤسس للمحميين بس، محدش تاني ياخده أو يديه.
create or replace function public.set_guild_position(
  p_guild_slug text, p_position_key text, p_holder_name text,
  p_remove boolean, p_replace boolean default false
) returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if position_rank_order(p_position_key) is null then raise exception 'invalid_position'; end if;
  if p_position_key = 'founder' then
    if not is_protected_admin(auth.uid()) then raise exception 'founder_protected'; end if;
    if not p_remove and not exists (
      select 1 from protected_admins pa join profiles p on p.id = pa.user_id
      where trim(p_holder_name) in (p.username, p.anime_nickname)
    ) then raise exception 'founder_protected'; end if;
  end if;
  if not is_protected_admin(auth.uid())
     and coalesce(user_position_order(auth.uid()), 99) >= position_rank_order(p_position_key) then
    raise exception 'insufficient_authority';
  end if;
  if p_holder_name is null or char_length(trim(p_holder_name)) < 1 then raise exception 'name_required'; end if;
  if p_remove then
    delete from guild_positions where guild_slug = p_guild_slug
      and position_key = p_position_key and holder_name = trim(p_holder_name);
  else
    if p_replace then
      delete from guild_positions where guild_slug = p_guild_slug and position_key = p_position_key;
    end if;
    delete from guild_positions where guild_slug = p_guild_slug
      and holder_name = trim(p_holder_name) and position_key <> p_position_key;
    insert into guild_positions (guild_slug, position_key, holder_name)
    values (p_guild_slug, p_position_key, trim(p_holder_name))
    on conflict (guild_slug, position_key, holder_name) do nothing;
  end if;
  select id into v_user from profiles
  where username = trim(p_holder_name) or anime_nickname = trim(p_holder_name) limit 1;
  if v_user is not null and not p_remove then
    perform push_notification(v_user, 'position_assigned',
      jsonb_build_object('position', p_position_key, 'guild', p_guild_slug));
  elsif v_user is not null and p_remove and not is_protected_admin(v_user)
    and not exists (select 1 from guild_positions where holder_name = trim(p_holder_name)) then
    delete from user_roles where user_id = v_user;
    update profiles set rank_id = (select id from rank_definitions where level = 1)
    where id = v_user;
  end if;
  perform log_audit(case when p_remove then 'position_removed' else 'position_assigned' end,
    'guild_position', p_guild_slug || ':' || p_position_key,
    jsonb_build_object('holder', trim(p_holder_name)));
end $$;
grant execute on function public.set_guild_position(text, text, text, boolean, boolean) to authenticated;
