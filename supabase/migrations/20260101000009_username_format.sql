-- Usernames are real names now: Arabic or English letters, numbers, spaces,
-- dots, dashes and underscores, 2-32 characters, not symbols only.
alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check check (
  char_length(username) between 2 and 32
  and username ~ '^[[:alpha:][:digit:] ._؀-ۿ-]+$'
  and username ~ '[[:alpha:][:digit:]]'
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_username text := regexp_replace(trim(coalesce(new.raw_user_meta_data->>'username', '')), '\s+', ' ', 'g');
  v_nick text := trim(coalesce(new.raw_user_meta_data->>'anime_nickname', ''));
  v_slug text := lower(trim(coalesce(new.raw_user_meta_data->>'guild_slug', '')));
  v_guild uuid;
  v_lang text := coalesce(new.raw_user_meta_data->>'language', 'ar');
  v_rank uuid;
begin
  if char_length(v_username) < 2 or char_length(v_username) > 32
     or v_username !~ '^[[:alpha:][:digit:] ._؀-ۿ-]+$'
     or v_username !~ '[[:alpha:][:digit:]]' then raise exception 'invalid_username'; end if;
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
