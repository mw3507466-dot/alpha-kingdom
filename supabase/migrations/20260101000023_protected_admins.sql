-- Sherlock and Kayan run the kingdom together, for good.
create table if not exists public.protected_admins (
  user_id uuid primary key references public.profiles(id) on delete restrict
);
alter table public.protected_admins enable row level security;
revoke all on public.protected_admins from anon, authenticated;

insert into public.protected_admins (user_id)
select id from public.profiles
where username in ('々SHERLOCK★', 'كيان')
   or anime_nickname in ('々SHERLOCK★', 'كيان')
on conflict do nothing;

do $$
begin
  if (select count(*) from public.protected_admins) < 2 then
    raise notice 'protected admins not registered yet, see README';
  end if;
end $$;

-- Full control: founder role, admin role, top rank, every permission.
insert into public.user_roles (user_id, role_id, granted_by)
select pa.user_id, r.id, pa.user_id
from public.protected_admins pa
join public.roles r on r.key in ('founder', 'admin')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, p.key from public.roles r cross join public.permissions p
where r.key = 'founder'
on conflict do nothing;

update public.profiles p
set rank_id = (select id from public.rank_definitions order by level desc limit 1),
    status = 'active'
where p.id in (select user_id from public.protected_admins);

create or replace function public.is_protected_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from protected_admins where user_id = p_user);
$$;

create or replace function public.protect_admin_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_protected_admin(old.user_id)
     and exists (select 1 from roles where id = old.role_id and key in ('founder', 'president', 'admin')) then
    raise exception 'founder_protected';
  end if;
  return old;
end $$;
drop trigger if exists protected_admin_role on public.user_roles;
create trigger protected_admin_role
before delete or update on public.user_roles
for each row execute function public.protect_admin_role();

create or replace function public.protect_admin_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_old_level int; v_new_level int;
begin
  if tg_op = 'DELETE' then
    if is_protected_admin(old.id) then raise exception 'founder_protected'; end if;
    return old;
  end if;
  if is_protected_admin(old.id) then
    if new.status = 'banned' then raise exception 'founder_protected'; end if;
    select level into v_old_level from rank_definitions where id = old.rank_id;
    select level into v_new_level from rank_definitions where id = new.rank_id;
    if coalesce(v_new_level, 0) < coalesce(v_old_level, 0) then
      raise exception 'founder_protected';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists protected_admin_profile on public.profiles;
create trigger protected_admin_profile
before update or delete on public.profiles
for each row execute function public.protect_admin_profile();

create or replace function public.protect_admin_position() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from protected_admins pa join profiles p on p.id = pa.user_id
    where old.holder_name in (p.username, p.anime_nickname)
  ) then
    raise exception 'founder_protected';
  end if;
  return old;
end $$;
drop trigger if exists protected_admin_position on public.guild_positions;
create trigger protected_admin_position
before delete or update on public.guild_positions
for each row execute function public.protect_admin_position();
