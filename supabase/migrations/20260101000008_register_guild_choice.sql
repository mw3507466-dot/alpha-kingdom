-- Registration must not fail just because the chosen branch is not in the
-- guilds table yet. The choice is kept on the profile and linked as soon as
-- the branch exists.
alter table public.profiles add column if not exists pending_guild_slug text
  check (pending_guild_slug is null or pending_guild_slug ~ '^[a-z0-9-]{2,40}$');

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_username text := trim(coalesce(new.raw_user_meta_data->>'username', ''));
  v_nick text := trim(coalesce(new.raw_user_meta_data->>'anime_nickname', ''));
  v_slug text := lower(trim(coalesce(new.raw_user_meta_data->>'guild_slug', '')));
  v_guild uuid;
  v_lang text := coalesce(new.raw_user_meta_data->>'language', 'ar');
  v_rank uuid;
begin
  if v_username !~ '^[A-Za-z0-9_]{3,24}$' then raise exception 'invalid_username'; end if;
  if char_length(v_nick) < 1 or char_length(v_nick) > 40 then raise exception 'invalid_nickname'; end if;
  if exists (select 1 from profiles where lower(username) = lower(v_username)) then raise exception 'username_taken'; end if;
  if v_lang not in ('ar','en') then v_lang := 'ar'; end if;
  begin v_guild := (new.raw_user_meta_data->>'guild_id')::uuid; exception when others then v_guild := null; end;
  if v_guild is not null and not exists (select 1 from guilds where id = v_guild and not is_archived) then
    v_guild := null;
  end if;
  if v_guild is null and v_slug ~ '^[a-z0-9-]{2,40}$' then
    select id into v_guild from guilds where slug = v_slug and not is_archived;
  end if;
  select id into v_rank from rank_definitions where level = 1;
  insert into profiles (id, username, anime_nickname, guild_id, pending_guild_slug, rank_id, language)
  values (new.id, v_username, v_nick, v_guild,
          case when v_guild is null and v_slug ~ '^[a-z0-9-]{2,40}$' then v_slug end,
          v_rank, v_lang);
  insert into wallets (user_id) values (new.id);
  return new;
end $$;

-- When a branch is created (or un-archived), link everyone who chose it.
create or replace function public.link_pending_guild_members() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.is_archived then
    update profiles set guild_id = new.id, pending_guild_slug = null
    where guild_id is null and pending_guild_slug = new.slug;
  end if;
  return new;
end $$;
revoke execute on function public.link_pending_guild_members() from public, anon, authenticated;
drop trigger if exists guilds_link_pending on public.guilds;
create trigger guilds_link_pending after insert or update of slug, is_archived on public.guilds
  for each row execute function public.link_pending_guild_members();

-- Make sure the six official branches exist, then link any waiting members.
insert into public.guilds (slug, name, description_ar, description_en) values
  ('zero','ZERO','مملكة العظمة — أحد أقسام A.L.F. الرسمية.','Kingdom of Greatness — an official A.L.F. guild.'),
  ('king','KING','مملكة العظمة — أحد أقسام A.L.F. الرسمية.','Kingdom of Greatness — an official A.L.F. guild.'),
  ('fire','FIRE','مملكة العظمة — أحد أقسام A.L.F. الرسمية.','Kingdom of Greatness — an official A.L.F. guild.'),
  ('eclipse','ECLIPSE','مملكة العظمة — أحد أقسام A.L.F. الرسمية.','Kingdom of Greatness — an official A.L.F. guild.'),
  ('stellar','STELLAR','مملكة العظمة — أحد أقسام A.L.F. الرسمية.','Kingdom of Greatness — an official A.L.F. guild.'),
  ('nova','NOVA','مملكة العظمة — أحد أقسام A.L.F. الرسمية.','Kingdom of Greatness — an official A.L.F. guild.')
on conflict (slug) do update
  set name = excluded.name,
      description_ar = excluded.description_ar,
      description_en = excluded.description_en,
      is_archived = false;

update public.profiles p set guild_id = g.id, pending_guild_slug = null
from public.guilds g
where p.guild_id is null and p.pending_guild_slug = g.slug and not g.is_archived;
