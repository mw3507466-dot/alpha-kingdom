-- Rank seats inside every branch. Everyone can read who holds a seat;
-- only the president (top seats) can appoint or remove holders.

create table public.guild_positions (
  id uuid primary key default gen_random_uuid(),
  guild_slug text not null,
  position_key text not null,
  holder_name text not null,
  user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (guild_slug, position_key, holder_name)
);

alter table public.guild_positions enable row level security;

create policy guild_positions_read on public.guild_positions
  for select to anon, authenticated using (true);

create policy guild_positions_write on public.guild_positions
  for all to authenticated
  using (public.is_president(auth.uid()))
  with check (public.is_president(auth.uid()));

-- starting holders in ZERO, same names as the group description
insert into public.guild_positions (guild_slug, position_key, holder_name) values
  ('zero', 'founder', 'غوكو 🐉'),
  ('zero', 'emperor', 'ساياما 👑'),
  ('zero', 'vice_emperor', 'توكا 🌕'),
  ('zero', 'lord', 'سانجي 🧚'),
  ('zero', 'marquis', 'إيساغي 🪽'),
  ('zero', 'vice_marquis', 'سونغ 🐉'),
  ('zero', 'vice_marquis', 'غوكو بلاك 🍂'),
  ('zero', 'gorosei', 'باين 🪉'),
  ('zero', 'sinoso', 'غوجو'),
  ('zero', 'king', 'اكازا 🐉'),
  ('zero', 'princes', 'شيكامارو ⚡'),
  ('zero', 'admiral', 'زينيتسو 🍃'),
  ('zero', 'vice_admirals', 'آيزين 🔥'),
  ('zero', 'brigadier', 'سوكونا'),
  ('zero', 'pawn_giver', 'باور'),
  ('zero', 'interaction_king', 'سوكونا')
on conflict (guild_slug, position_key, holder_name) do nothing;

create or replace function public.set_guild_position(
  p_guild_slug text,
  p_position_key text,
  p_holder_name text,
  p_remove boolean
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
    insert into guild_positions (guild_slug, position_key, holder_name)
    values (p_guild_slug, p_position_key, trim(p_holder_name))
    on conflict (guild_slug, position_key, holder_name) do nothing;
  end if;
end;
$$;

grant execute on function public.set_guild_position(text, text, text, boolean) to authenticated;
