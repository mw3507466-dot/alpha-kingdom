-- إصلاحات مراجعة: محدش ينزّل اللي فوقه، والصلاحية بالحساب مش بالاسم.

-- ربط مناصب الأقسام بالحساب نفسه.
update public.guild_positions gp
set user_id = p.id
from public.profiles p
where gp.user_id is null
  and gp.holder_name in (p.username, p.anime_nickname);

create or replace function public.user_position_order(p_user uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when is_protected_admin(p_user) then 0 else (
    select min(position_rank_order(gp.position_key))
    from guild_positions gp
    where gp.user_id = p_user
  ) end;
$$;

create or replace function public.protect_admin_position() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_protected_admin(auth.uid()) and (
    is_protected_admin(old.user_id)
    or exists (
      select 1 from protected_admins pa join profiles p on p.id = pa.user_id
      where old.holder_name in (p.username, p.anime_nickname)
    )
  ) then
    raise exception 'founder_protected';
  end if;
  return old;
end $$;

-- تغيير الاسم يحدّث اسم صاحب المنصب، والصلاحية تفضل مع الحساب.
create or replace function public.change_username(p_new text) returns text
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_new text := trim(coalesce(p_new, '')); v_email text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  v_new := regexp_replace(v_new, '\s+', ' ', 'g');
  if char_length(v_new) < 2 or char_length(v_new) > 40
     or v_new ~ '[\x00-\x1F\x7F-\x9F]' then
    raise exception 'invalid_username';
  end if;
  if exists (select 1 from profiles where lower(username) = lower(v_new) and id <> v_uid) then
    raise exception 'username_taken';
  end if;
  select email into v_email from auth.users where id = v_uid;
  if v_email is null then raise exception 'not_authenticated'; end if;
  delete from username_logins where user_id = v_uid;
  insert into username_logins (username_lower, user_id, login_email)
  values (lower(v_new), v_uid, v_email);
  update profiles set username = v_new where id = v_uid;
  update guild_positions set holder_name = v_new where user_id = v_uid;
  return v_new;
end $$;
grant execute on function public.change_username(text) to authenticated;

-- منح المنصب: محدش يمنح أو ينزّل حد في مستواه أو أعلى منه.
create or replace function public.grant_role(p_user uuid, p_role_key text) returns void
language plpgsql security definer set search_path = public as $$
declare v_role roles%rowtype; v_name text;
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
  if not is_protected_admin(auth.uid()) then
    if v_role.level <= role_level_of(auth.uid()) then
      raise exception 'insufficient_authority';
    end if;
    if role_level_of(p_user) <= role_level_of(auth.uid()) then
      raise exception 'insufficient_authority';
    end if;
    if p_user = auth.uid() then raise exception 'cannot_modify_self'; end if;
  end if;
  if v_role.key <> 'kingdom_founder' then
    delete from guild_positions where position_key = 'founder' and user_id = p_user;
  end if;
  delete from user_roles
  where user_id = p_user
    and not (is_protected_admin(p_user)
      and role_id in (select id from roles where key in ('founder', 'president', 'admin')));
  insert into user_roles (user_id, role_id, granted_by)
  values (p_user, v_role.id, auth.uid())
  on conflict (user_id, role_id) do nothing;
  if v_role.key = 'kingdom_founder' then
    select username into v_name from profiles where id = p_user;
    delete from guild_positions
    where position_key = 'founder'
      and guild_slug in ('zero', 'king', 'fire', 'eclipse', 'stellar', 'nova');
    insert into guild_positions (guild_slug, position_key, holder_name, user_id)
    select slug, 'founder', v_name, p_user
    from unnest(array['zero', 'king', 'fire', 'eclipse', 'stellar', 'nova']) as slug
    on conflict (guild_slug, position_key, holder_name) do nothing;
  end if;
  perform log_audit('role_granted', 'user', p_user::text, jsonb_build_object('role', p_role_key));
  perform push_notification(p_user, 'role_granted', jsonb_build_object('role', p_role_key));
end $$;
grant execute on function public.grant_role(uuid, text) to authenticated;

-- سحب المنصب: لنفسك مسموح، ولغيرك لازم تكون أعلى منه.
create or replace function public.revoke_role(p_user uuid, p_role_key text) returns void
language plpgsql security definer set search_path = public as $$
declare v_role roles%rowtype; v_name text;
begin
  if not has_permission('settings.manage') and not is_protected_admin(auth.uid())
     and p_user <> auth.uid() then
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
  if not is_protected_admin(auth.uid()) and p_user <> auth.uid() then
    if v_role.level <= role_level_of(auth.uid())
       or role_level_of(p_user) <= role_level_of(auth.uid()) then
      raise exception 'insufficient_authority';
    end if;
  end if;
  delete from user_roles where user_id = p_user and role_id = v_role.id;
  if v_role.key = 'kingdom_founder' then
    delete from guild_positions where position_key = 'founder' and user_id = p_user;
  end if;
  select username into v_name from profiles where id = p_user;
  if not exists (select 1 from user_roles where user_id = p_user)
     and not exists (select 1 from guild_positions where user_id = p_user) then
    update profiles set rank_id = (select id from rank_definitions where level = 1)
    where id = p_user;
  end if;
  perform log_audit('role_revoked', 'user', p_user::text, jsonb_build_object('role', p_role_key));
end $$;
grant execute on function public.revoke_role(uuid, text) to authenticated;

-- منصب القسم ما يمسحش الرتب الإدارية، والمؤسس مربوط برتبته.
create or replace function public.set_guild_position(
  p_guild_slug text, p_position_key text, p_holder_name text,
  p_remove boolean, p_replace boolean default false
) returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_had_founder boolean;
begin
  if position_rank_order(p_position_key) is null then raise exception 'invalid_position'; end if;
  if not is_protected_admin(auth.uid())
     and coalesce(user_position_order(auth.uid()), 99) >= position_rank_order(p_position_key) then
    raise exception 'insufficient_authority';
  end if;
  if p_holder_name is null or char_length(trim(p_holder_name)) < 1 then raise exception 'name_required'; end if;
  select id into v_user from profiles
  where username = trim(p_holder_name) or anime_nickname = trim(p_holder_name) limit 1;
  if p_remove then
    delete from guild_positions
    where guild_slug = p_guild_slug and position_key = p_position_key
      and (holder_name = trim(p_holder_name) or (v_user is not null and user_id = v_user));
    if p_position_key = 'founder' and v_user is not null then
      delete from user_roles
      where user_id = v_user
        and role_id in (select id from roles where key = 'kingdom_founder');
    end if;
  else
    if p_replace then
      delete from guild_positions where guild_slug = p_guild_slug and position_key = p_position_key;
    end if;
    v_had_founder := v_user is not null and exists (
      select 1 from guild_positions
      where user_id = v_user and position_key = 'founder' and p_position_key <> 'founder'
    );
    delete from guild_positions
    where guild_slug = p_guild_slug and position_key <> p_position_key
      and (holder_name = trim(p_holder_name) or (v_user is not null and user_id = v_user));
    insert into guild_positions (guild_slug, position_key, holder_name, user_id)
    values (p_guild_slug, p_position_key, trim(p_holder_name), v_user)
    on conflict (guild_slug, position_key, holder_name) do update set user_id = excluded.user_id;
    if v_had_founder then
      delete from user_roles
      where user_id = v_user
        and role_id in (select id from roles where key = 'kingdom_founder');
    end if;
    if p_position_key = 'founder' and v_user is not null then
      delete from user_roles
      where user_id = v_user
        and not (is_protected_admin(v_user)
          and role_id in (select id from roles where key in ('founder', 'president', 'admin')));
      insert into user_roles (user_id, role_id, granted_by)
      select v_user, id, auth.uid() from roles where key = 'kingdom_founder'
      on conflict (user_id, role_id) do nothing;
    end if;
  end if;
  if v_user is not null and not p_remove then
    perform push_notification(v_user, 'position_assigned',
      jsonb_build_object('position', p_position_key, 'guild', p_guild_slug));
  elsif v_user is not null and p_remove and not is_protected_admin(v_user)
    and not exists (select 1 from guild_positions where user_id = v_user)
    and not exists (select 1 from user_roles where user_id = v_user) then
    update profiles set rank_id = (select id from rank_definitions where level = 1)
    where id = v_user;
  end if;
  perform log_audit(case when p_remove then 'position_removed' else 'position_assigned' end,
    'guild_position', p_guild_slug || ':' || p_position_key,
    jsonb_build_object('holder', trim(p_holder_name)));
end $$;
grant execute on function public.set_guild_position(text, text, text, boolean, boolean) to authenticated;

-- المؤسس أدمن قوي من غير إدارة الإعدادات، ومستويات الأدمن والأمير متطابقة.
delete from public.role_permissions
where permission_key = 'settings.manage'
  and role_id in (select id from public.roles where key = 'kingdom_founder');

insert into public.roles (key, name_en, name_ar, level, is_system) values
  ('admiral', 'Guild Admiral', 'أمير القسم', 4, true)
on conflict (key) do update set level = 4;
update public.roles set level = 5 where key = 'admin';
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key from public.roles r
join public.permissions p on p.key in (
  'members.view', 'members.edit', 'members.warn', 'members.kick_request',
  'ranks.approve_requests', 'reports.view', 'reports.manage',
  'announcements.publish', 'guilds.manage_members'
)
where r.key = 'admiral'
on conflict do nothing;
