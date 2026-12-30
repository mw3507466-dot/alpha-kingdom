-- تسجيل إصلاحات اتنفذت على الإنتاج: الدخول باليوزر وحماية المحميين.
create or replace function public.login_alias(p_identifier text)
returns text language sql stable security definer
set search_path = public, pg_temp as $$
  select ul.login_email from public.username_logins ul
  where ul.username_lower = lower(btrim(p_identifier))
    and ul.login_email ~* '^[^@[:space:]]+@alpha-kingdom\.app$'
  limit 1;
$$;
revoke execute on function public.login_alias(text) from public;
grant execute on function public.login_alias(text) to anon, authenticated;

create or replace function public.guard_protected()
returns trigger language plpgsql security definer
set search_path = public as $$
declare v_actor uuid := auth.uid();
begin
  if v_actor is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op in ('UPDATE', 'DELETE')
     and exists (select 1 from public.protected_admins where user_id = old.id)
     and not exists (select 1 from public.protected_admins where user_id = v_actor) then
    raise exception 'protected_account';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists guard_protected_profiles on public.profiles;
create trigger guard_protected_profiles
before update or delete on public.profiles
for each row execute function public.guard_protected();

create or replace function public.set_protected(p_target uuid, p_protected boolean)
returns void language plpgsql security definer
set search_path = public as $$
declare v_actor uuid := auth.uid();
begin
  if not exists (select 1 from public.protected_admins where user_id = v_actor) then
    raise exception 'not_protected';
  end if;
  if p_protected then
    insert into public.protected_admins (user_id) values (p_target)
    on conflict do nothing;
  else
    if (select count(*) from public.protected_admins) <= 1 then
      raise exception 'last_protected';
    end if;
    delete from public.protected_admins where user_id = p_target;
  end if;
  insert into public.administration_audit_logs (actor_id, action, target_id, details)
  values (v_actor, case when p_protected then 'protect' else 'unprotect' end,
    p_target::text, jsonb_build_object('protected', p_protected));
end;
$$;
revoke execute on function public.set_protected(uuid, boolean) from public, anon;
grant execute on function public.set_protected(uuid, boolean) to authenticated;
