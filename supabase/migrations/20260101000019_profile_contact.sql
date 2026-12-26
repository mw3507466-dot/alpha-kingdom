-- Optional WhatsApp username or phone shown on the member profile.
alter table public.profiles
  add column if not exists contact text not null default ''
  check (char_length(contact) <= 80);

grant update (contact) on public.profiles to authenticated;
