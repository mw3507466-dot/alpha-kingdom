-- Changing your username keeps the same account: login follows the new name.
create table if not exists public.username_logins (
  username_lower text primary key,
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  login_email text not null
);
alter table public.username_logins enable row level security;
revoke all on public.username_logins from anon, authenticated;

insert into public.username_logins (username_lower, user_id, login_email)
select lower(p.username), p.id, u.email
from public.profiles p join auth.users u on u.id = p.id
where u.email is not null
on conflict (username_lower) do nothing;

create or replace function public.resolve_login_email(p_username text) returns text
language sql stable security definer set search_path = public as $$
  select login_email from username_logins
  where username_lower = lower(trim(coalesce(p_username, '')));
$$;
grant execute on function public.resolve_login_email(text) to anon, authenticated;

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
  return v_new;
end $$;
grant execute on function public.change_username(text) to authenticated;
