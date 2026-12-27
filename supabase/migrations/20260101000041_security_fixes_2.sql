-- Safe to run more than once. Run it after 0040.

-- 1) Nobody may move or demote a member at or above their own level.
create or replace function public._guard_seat_target(p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_mine int := coalesce(user_position_order(auth.uid()), 99);
begin
  if p_target is null or p_target = auth.uid() or is_protected_admin(auth.uid()) then return; end if;
  if coalesce(user_position_order(p_target), 99) <= v_mine
     or (role_level_of(p_target) <= 3 and v_mine >= 3) then
    raise exception 'insufficient_authority';
  end if;
end $$;
revoke execute on function public._guard_seat_target(uuid) from public, anon, authenticated;

do $$
declare v_def text := pg_get_functiondef('public.set_guild_position(text,text,text,boolean,boolean)'::regprocedure);
begin
  if position('_guard_seat_target' in v_def) = 0 then
    v_def := replace(v_def, 'if p_remove then',
      'perform public._guard_seat_target(v_user);
  if p_remove then');
    if position('_guard_seat_target' in v_def) = 0 then raise exception 'set_guild_position not patched'; end if;
    execute v_def;
  end if;
end $$;

-- 2) Login after a username change. Returns only internal (made up) addresses,
--    never a member's real email.
create or replace function public.login_alias(p_username text) returns text
language sql stable security definer set search_path = public as $$
  select login_email from username_logins
  where username_lower = lower(trim(coalesce(p_username, '')))
    and login_email like '%@alpha-kingdom.app';
$$;
grant execute on function public.login_alias(text) to anon, authenticated;

-- 3) Restore the casino rules if the first version of this file was run.
do $$
declare v_def text := pg_get_functiondef('public.settle_game(text,bigint,bigint)'::regprocedure);
begin
  if position('apply_halving' in v_def) > 0 then
    v_def := replace(v_def, 'greatest(500 - v_profit, 0)', 'greatest(3000 - v_profit, 0)');
    v_def := replace(v_def, 'perform public.apply_halving();', '');
    execute v_def;
  end if;
end $$;

-- 4) Internal functions are not public. The per-schema revoke in 0006 did not
--    remove the PUBLIC default, so set it globally for future functions too.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;
revoke execute on function public._daily_question_for(date) from public, anon, authenticated;
revoke execute on function public.report_count(uuid), public.report_counts() from public, anon;
grant execute on function public.report_count(uuid), public.report_counts() to authenticated;

-- 5) Salary stays private. A column revoke does nothing while a table-wide
--    grant exists. New profile columns now need their own "grant select".
revoke select on public.profiles from anon, authenticated;
do $$
declare v_cols text;
begin
  select string_agg(quote_ident(column_name), ', ') into v_cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'profiles'
    and column_name not in ('salary', 'last_salary_at');
  execute format('grant select (%s) on public.profiles to authenticated', v_cols);
end $$;

-- 6) Only the protected admins may change their own balance.
do $$
declare v_def text := pg_get_functiondef('public.admin_adjust_balance(uuid,bigint,text)'::regprocedure);
begin
  if position('cannot_modify_self' in v_def) = 0 then
    v_def := replace(v_def, 'if p_delta is null or p_delta = 0',
      'if p_user = auth.uid() and not public.is_protected_admin(auth.uid()) then raise exception ''cannot_modify_self''; end if;
  if p_delta is null or p_delta = 0');
    if position('cannot_modify_self' in v_def) = 0 then raise exception 'admin_adjust_balance not patched'; end if;
    execute v_def;
  end if;
end $$;
