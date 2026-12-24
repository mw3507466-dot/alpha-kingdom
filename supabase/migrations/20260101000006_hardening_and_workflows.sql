-- Upgrade migration: function-privilege hardening + workflow RPCs that had no database entry point.
-- Safe to run on a database that already has migrations 0001-0005 (all statements are idempotent).

-- Guild Admiral assignment (permission: guilds.manage_members). One active Admiral per guild is also enforced by index.
create or replace function public.assign_guild_leader(p_guild uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('guilds.manage_members') then raise exception 'forbidden'; end if;
  if not exists (select 1 from guilds where id = p_guild and not is_archived) then raise exception 'invalid_guild'; end if;
  if not exists (select 1 from profiles where id = p_user and guild_id = p_guild and status = 'active') then
    raise exception 'member_not_in_guild';
  end if;
  update guild_leaders set is_active = false, ended_at = now() where guild_id = p_guild and is_active;
  insert into guild_leaders (guild_id, user_id) values (p_guild, p_user);
  perform log_audit('guild_leader_assigned', 'guild', p_guild::text, jsonb_build_object('user', p_user));
end $$;

create or replace function public.remove_guild_leader(p_guild uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('guilds.manage_members') then raise exception 'forbidden'; end if;
  update guild_leaders set is_active = false, ended_at = now() where guild_id = p_guild and is_active;
  perform log_audit('guild_leader_removed', 'guild', p_guild::text, '{}'::jsonb);
end $$;

-- Read-only leadership roster for the Leadership page (no emails, no ids).
create or replace function public.get_leadership()
returns table (role_key text, name_en text, name_ar text, level smallint, username text, anime_nickname text)
language sql stable security definer set search_path = public as $$
  select r.key, r.name_en, r.name_ar, r.level, p.username, p.anime_nickname
  from roles r
  left join user_roles ur on ur.role_id = r.id
  left join profiles p on p.id = ur.user_id
  where auth.uid() is not null
  order by r.level, p.anime_nickname;
$$;

-- Function privileges: nothing is callable by default; grant only what the client needs.
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public;

-- needed by RLS policies and storage policies
grant execute on function public.has_permission(text) to anon, authenticated;
grant execute on function public.is_guild_admiral(uuid) to anon, authenticated;
-- anonymous-safe
grant execute on function public.is_username_available(text) to anon, authenticated;
grant execute on function public.search_help(text, text, int, int) to anon, authenticated;
-- authenticated RPCs (each re-checks permissions internally)
grant execute on function
  public.transfer_funds(text, bigint, text),
  public.admin_adjust_balance(uuid, bigint, text),
  public.request_rank(uuid, text),
  public.review_rank_request(uuid, boolean, text),
  public.admin_assign_rank(uuid, uuid, text),
  public.admin_update_member(uuid, text, uuid),
  public.ban_member(uuid, text, text, int),
  public.unban_member(uuid),
  public.grant_role(uuid, text),
  public.revoke_role(uuid, text),
  public.submit_report(uuid, text, text),
  public.update_report(uuid, text, text),
  public.admin_dashboard_stats(),
  public.assign_guild_leader(uuid, uuid),
  public.remove_guild_leader(uuid),
  public.get_leadership()
to authenticated;
