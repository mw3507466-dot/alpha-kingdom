-- إضافة أدمن لقسم تدخّله القسم نفسه بدل رفضه لأنه مش فيه.
create or replace function public.assign_guild_leader(p_guild uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (has_permission('guilds.manage_members') or is_president(auth.uid())
          or exists (select 1 from protected_admins where user_id = auth.uid()))
  then raise exception 'forbidden'; end if;
  if not exists (select 1 from guilds where id = p_guild and not is_archived) then
    raise exception 'invalid_guild';
  end if;
  update profiles set guild_id = p_guild
  where id = p_user and status = 'active';
  if not found then raise exception 'member_not_in_guild'; end if;
  insert into guild_leaders (guild_id, user_id) values (p_guild, p_user)
  on conflict (guild_id, user_id) where is_active do nothing;
  perform log_audit('guild_admin_assigned', 'guild', p_guild::text, jsonb_build_object('user', p_user));
  perform push_notification(p_user, 'role_granted', '{}'::jsonb);
end $$;
revoke execute on function public.assign_guild_leader(uuid, uuid) from public, anon;
grant execute on function public.assign_guild_leader(uuid, uuid) to authenticated;
