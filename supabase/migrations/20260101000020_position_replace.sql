-- Appointing to a one-person seat replaces the old holder instead of
-- leaving both names on it. Only the top seats may appoint or remove.
drop function if exists public.set_guild_position(text, text, text, boolean);

create or replace function public.set_guild_position(
  p_guild_slug text,
  p_position_key text,
  p_holder_name text,
  p_remove boolean,
  p_replace boolean default false
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_president(auth.uid()) then
    raise exception 'forbidden';
  end if;
  if p_holder_name is null or char_length(trim(p_holder_name)) < 1 then
    raise exception 'name_required';
  end if;
  if p_remove then
    delete from guild_positions
    where guild_slug = p_guild_slug
      and position_key = p_position_key
      and holder_name = trim(p_holder_name);
  else
    if p_replace then
      delete from guild_positions
      where guild_slug = p_guild_slug
        and position_key = p_position_key;
    end if;
    insert into guild_positions (guild_slug, position_key, holder_name)
    values (p_guild_slug, p_position_key, trim(p_holder_name))
    on conflict (guild_slug, position_key, holder_name) do nothing;
  end if;
  perform log_audit(
    case when p_remove then 'position_removed' else 'position_assigned' end,
    'guild_position',
    p_guild_slug || ':' || p_position_key,
    jsonb_build_object('holder', trim(p_holder_name))
  );
end;
$$;

grant execute on function public.set_guild_position(text, text, text, boolean, boolean) to authenticated;
