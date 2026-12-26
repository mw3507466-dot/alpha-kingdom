-- Sherlock and Kayan can remove each other; nobody else can touch them.
create or replace function public.protect_admin_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_protected_admin(old.user_id) and not is_protected_admin(auth.uid())
     and exists (select 1 from roles where id = old.role_id and key in ('founder', 'president', 'admin')) then
    raise exception 'founder_protected';
  end if;
  return old;
end $$;

create or replace function public.protect_admin_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_old_level int; v_new_level int;
begin
  if tg_op = 'DELETE' then
    if is_protected_admin(old.id) and not is_protected_admin(auth.uid()) then
      raise exception 'founder_protected';
    end if;
    return old;
  end if;
  if is_protected_admin(old.id) and not is_protected_admin(auth.uid()) then
    if new.status = 'banned' then raise exception 'founder_protected'; end if;
    select level into v_old_level from rank_definitions where id = old.rank_id;
    select level into v_new_level from rank_definitions where id = new.rank_id;
    if coalesce(v_new_level, 0) < coalesce(v_old_level, 0) then
      raise exception 'founder_protected';
    end if;
  end if;
  return new;
end $$;

create or replace function public.protect_admin_position() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_protected_admin(auth.uid()) and exists (
    select 1 from protected_admins pa join profiles p on p.id = pa.user_id
    where old.holder_name in (p.username, p.anime_nickname)
  ) then
    raise exception 'founder_protected';
  end if;
  return old;
end $$;
