-- Tell the holder exactly which position they got or lost.
create or replace function public.set_guild_position(
  p_guild_slug text, p_position_key text, p_holder_name text,
  p_remove boolean, p_replace boolean default false
) returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid;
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
  select id into v_user from profiles
  where username = trim(p_holder_name) or anime_nickname = trim(p_holder_name) limit 1;
  if v_user is not null and not p_remove then
    perform push_notification(v_user, 'position_assigned',
      jsonb_build_object('position', p_position_key, 'guild', p_guild_slug));
  end if;
  perform log_audit(case when p_remove then 'position_removed' else 'position_assigned' end,
    'guild_position', p_guild_slug || ':' || p_position_key,
    jsonb_build_object('holder', trim(p_holder_name)));
end $$;
grant execute on function public.set_guild_position(text, text, text, boolean, boolean) to authenticated;
