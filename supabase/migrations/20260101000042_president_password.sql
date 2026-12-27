-- The president password works on the database again. It is stored only as a
-- bcrypt hash that the site cannot read, and it is set from the SQL editor.
-- Safe to run more than once. Do not re-run 0016 after this file.
create extension if not exists pgcrypto;

create table if not exists public.president_secret (
  id boolean primary key default true check (id),
  hash text not null
);
create table if not exists public.president_attempts (
  user_id uuid not null,
  at timestamptz not null default now()
);
alter table public.president_secret enable row level security;
alter table public.president_attempts enable row level security;
revoke all on public.president_secret, public.president_attempts from anon, authenticated;

create or replace function public.set_president_password(p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_password is null or char_length(p_password) < 12 then
    raise exception 'use at least 12 characters';
  end if;
  insert into president_secret (id, hash) values (true, crypt(p_password, gen_salt('bf', 10)))
  on conflict (id) do update set hash = excluded.hash;
end $$;
revoke execute on function public.set_president_password(text) from public, anon, authenticated;

create or replace function public.claim_president(p_code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare v_uid uuid := auth.uid(); v_hash text; v_role uuid; v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select hash into v_hash from president_secret;
  select id into v_role from roles where key = 'president';
  if v_hash is null or exists (select 1 from user_roles where user_id = v_uid and role_id = v_role) then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('president:' || v_uid::text, 0));
  delete from president_attempts where at < now() - interval '1 hour';
  if (select count(*) from president_attempts where user_id = v_uid) >= 10 then return false; end if;
  if crypt(coalesce(p_code, ''), v_hash) <> v_hash then
    insert into president_attempts (user_id) values (v_uid);
    return false;
  end if;
  insert into user_roles (user_id, role_id, granted_by) values (v_uid, v_role, v_uid)
  on conflict do nothing;
  -- warnings, bans and appointments need a seat, not only the role
  select username into v_name from profiles where id = v_uid;
  insert into guild_positions (guild_slug, position_key, holder_name, user_id)
  values ('zero', 'programmer', v_name, v_uid)
  on conflict (guild_slug, position_key, holder_name) do update set user_id = excluded.user_id;
  perform log_audit('president_claimed', 'user', v_uid::text, '{}'::jsonb);
  return true;
end $$;
revoke execute on function public.claim_president(text) from public, anon;
grant execute on function public.claim_president(text) to authenticated;
