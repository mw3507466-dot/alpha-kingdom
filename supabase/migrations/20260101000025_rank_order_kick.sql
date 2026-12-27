-- Empty ranks, ordered authority, strong/light admins, salary every 10 days.
do $$
begin
  -- first run only: running this file again must not wipe the positions
  if to_regprocedure('public.user_position_order(uuid)') is null then
    alter table public.guild_positions disable trigger protected_admin_position;
    delete from public.guild_positions;
    alter table public.guild_positions enable trigger protected_admin_position;
  end if;
end $$;

create or replace function public.position_rank_order(p_key text) returns int
language sql immutable as $$
  select case p_key
    when 'programmer' then 1 when 'vice_programmer' then 2
    when 'founder' then 3 when 'vice_founder' then 4 when 'emperor' then 5
    when 'vice_emperor' then 6 when 'lord' then 7 when 'vice_lord' then 8
    when 'marquis' then 9 when 'gorosei' then 10 when 'dream_lord' then 11
    when 'vice_gorosei' then 12 when 'count' then 13 when 'vice_counts' then 14
    when 'yonko' then 15 when 'quincy' then 16 when 'sinoso' then 17
    when 'king' then 18 when 'vice_kings' then 19 when 'princes' then 20
    when 'vice_princes' then 21 end;
$$;

create or replace function public.user_position_order(p_user uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when is_protected_admin(p_user) then 0 else (
    select min(position_rank_order(gp.position_key))
    from guild_positions gp join profiles p on p.id = p_user
    where gp.holder_name in (p.username, p.anime_nickname)
  ) end;
$$;

create or replace function public.is_strong_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_protected_admin(p_user) or is_president(p_user)
    or coalesce(user_position_order(p_user), 99) <= 9;
$$;

create or replace function public.is_light_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(user_position_order(p_user), 99) between 10 and 21;
$$;

create or replace function public.can_act_on_member(p_actor uuid, p_target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_actor is not null and p_actor <> p_target
    and not is_protected_admin(p_target)
    and user_position_order(p_actor) is not null
    and (user_position_order(p_target) is null
      or user_position_order(p_actor) < user_position_order(p_target));
$$;

create or replace function public.can_kick_member(p_actor uuid, p_target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_strong_admin(p_actor) and can_act_on_member(p_actor, p_target);
$$;

-- Strong ranks can do everything programmers can, except touch protected admins.
create or replace function public.has_permission(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_strong_admin(auth.uid()) or exists (
    select 1 from user_roles ur
    join role_permissions rp on rp.role_id = ur.role_id
    where ur.user_id = auth.uid() and rp.permission_key = p_key);
$$;

create or replace function public.is_admin_user(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_strong_admin(p_user) or exists (
    select 1 from user_roles ur join roles r on r.id = ur.role_id
    where ur.user_id = p_user and r.level <= 5)
  or exists (select 1 from guild_leaders where user_id = p_user and is_active);
$$;

create or replace function public.set_guild_position(
  p_guild_slug text, p_position_key text, p_holder_name text,
  p_remove boolean, p_replace boolean default false
) returns void language plpgsql security definer set search_path = public as $$
begin
  if position_rank_order(p_position_key) is null then raise exception 'invalid_position'; end if;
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
    insert into guild_positions (guild_slug, position_key, holder_name)
    values (p_guild_slug, p_position_key, trim(p_holder_name))
    on conflict (guild_slug, position_key, holder_name) do nothing;
  end if;
  perform log_audit(case when p_remove then 'position_removed' else 'position_assigned' end,
    'guild_position', p_guild_slug || ':' || p_position_key,
    jsonb_build_object('holder', trim(p_holder_name)));
end $$;
grant execute on function public.set_guild_position(text, text, text, boolean, boolean) to authenticated;

create or replace function public.warn_member(p_user uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not can_act_on_member(auth.uid(), p_user) then raise exception 'insufficient_authority'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then raise exception 'reason_required'; end if;
  insert into warnings (user_id, issued_by, reason) values (p_user, auth.uid(), trim(p_reason)) returning id into v_id;
  perform log_audit('member_warned', 'user', p_user::text, jsonb_build_object('reason', p_reason));
  perform push_notification(p_user, 'warning_issued', jsonb_build_object('reason', p_reason));
  return v_id;
end $$;
grant execute on function public.warn_member(uuid, text) to authenticated;

create or replace function public.ban_member(p_user uuid, p_kind text, p_reason text, p_hours int default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_kind not in ('mute','temporary','permanent') then raise exception 'invalid_kind'; end if;
  if p_kind = 'mute' then
    if not can_act_on_member(auth.uid(), p_user) then raise exception 'insufficient_authority'; end if;
  elsif not can_kick_member(auth.uid(), p_user) then
    raise exception 'insufficient_authority';
  end if;
  if p_kind <> 'permanent' and (p_hours is null or p_hours <= 0) then raise exception 'invalid_duration'; end if;
  insert into bans (user_id, kind, reason, issued_by, expires_at)
  values (p_user, p_kind, p_reason, auth.uid(), case when p_kind = 'permanent' then null else now() + make_interval(hours => p_hours) end)
  returning id into v_id;
  if p_kind = 'permanent' then update profiles set status = 'banned' where id = p_user; end if;
  perform log_audit('member_' || p_kind, 'user', p_user::text, jsonb_build_object('reason', p_reason, 'hours', p_hours));
  perform push_notification(p_user, 'sanction_issued', jsonb_build_object('kind', p_kind));
  return v_id;
end $$;
grant execute on function public.ban_member(uuid, text, text, int) to authenticated;

create or replace function public.request_kick(p_user uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_leader uuid;
begin
  if not can_kick_member(auth.uid(), p_user) then raise exception 'insufficient_authority'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then raise exception 'reason_required'; end if;
  begin
    insert into kick_requests (user_id, requested_by, reason) values (p_user, auth.uid(), trim(p_reason)) returning id into v_id;
  exception when unique_violation then raise exception 'kick_request_pending';
  end;
  perform log_audit('kick_requested', 'user', p_user::text, jsonb_build_object('reason', p_reason));
  for v_leader in select distinct ur.user_id from user_roles ur join roles r on r.id = ur.role_id where r.level <= 3 loop
    perform push_notification(v_leader, 'kick_requested', jsonb_build_object('reason', p_reason));
  end loop;
  return v_id;
end $$;
grant execute on function public.request_kick(uuid, text) to authenticated;

-- Light admins may move lower members between branches, nothing more here.
create or replace function public.admin_update_member(p_user uuid, p_nickname text, p_guild uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if is_light_admin(auth.uid()) then
    if not can_act_on_member(auth.uid(), p_user) then raise exception 'insufficient_authority'; end if;
    if p_guild is not null and not exists (select 1 from guilds where id = p_guild and not is_archived) then raise exception 'invalid_guild'; end if;
    update profiles set guild_id = coalesce(p_guild, guild_id) where id = p_user;
  else
    if not has_permission('members.edit') then raise exception 'forbidden'; end if;
    if is_protected_admin(p_user) and not is_protected_admin(auth.uid()) then raise exception 'founder_protected'; end if;
    if p_guild is not null and not exists (select 1 from guilds where id = p_guild and not is_archived) then raise exception 'invalid_guild'; end if;
    update profiles set anime_nickname = coalesce(nullif(trim(p_nickname), ''), anime_nickname),
      guild_id = coalesce(p_guild, guild_id) where id = p_user;
  end if;
  perform log_audit('member_updated', 'user', p_user::text, jsonb_build_object('nickname', p_nickname, 'guild', p_guild));
end $$;
grant execute on function public.admin_update_member(uuid, text, uuid) to authenticated;

create or replace function public.set_member_salary(p_user uuid, p_amount bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user = auth.uid() and not is_protected_admin(auth.uid()) then raise exception 'cannot_modify_self'; end if;
  if not (has_permission('salaries.manage') or is_president(auth.uid())) then raise exception 'forbidden'; end if;
  if p_amount is null or p_amount < 0 then raise exception 'invalid_amount'; end if;
  update profiles set salary = p_amount where id = p_user;
  if not found then raise exception 'user_not_found'; end if;
  perform log_audit('salary_set', 'user', p_user::text, jsonb_build_object('amount', p_amount));
end $$;
grant execute on function public.set_member_salary(uuid, bigint) to authenticated;

create or replace function public._pay_salary(p_user uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_amount bigint; v_mult int := 1;
begin
  select salary into v_amount from profiles
  where id = p_user and status = 'active' and salary > 0
    and (last_salary_at is null or last_salary_at < now() - interval '10 days') for update;
  if v_amount is null then return false; end if;
  select case when bool_or(r.key = 'founder') then 3 when bool_or(r.key = 'emperor') then 2 else 1 end
    into v_mult from user_roles ur join roles r on r.id = ur.role_id where ur.user_id = p_user;
  v_amount := v_amount * coalesce(v_mult, 1);
  update wallets set balance = balance + v_amount, updated_at = now() where user_id = p_user;
  insert into transactions (to_user, amount, kind, note) values (p_user, v_amount, 'salary', 'salary every 10 days');
  update profiles set last_salary_at = now() where id = p_user;
  perform push_notification(p_user, 'salary_paid', jsonb_build_object('amount', v_amount));
  return true;
end $$;
revoke execute on function public._pay_salary(uuid) from public, anon, authenticated;
