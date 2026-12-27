-- إصلاحات مراجعة 2026-12-27. آمن يتشغل أكتر من مرة.
-- ما يتنفذش غير بموافقة محمد، زي باقي تعديلات قاعدة البيانات.

-- 1) الدخول باليوزر يرجّع البريد الداخلي بس، عمره ما يكشف بريد حقيقي.
create or replace function public.login_alias(p_username text) returns text
language sql stable security definer set search_path = public as $$
  select login_email from username_logins
  where username_lower = lower(trim(coalesce(p_username, '')))
    and login_email like '%@alpha-kingdom.app';
$$;
revoke execute on function public.login_alias(text) from public;
grant execute on function public.login_alias(text) to anon, authenticated;

-- 2) حد محاولات كلمة سر الرئيس رجع: 10 محاولات غلط في الساعة.
-- كلمات سر الحسابات العادية (أقل من 12 حرف) ما تتحسبش محاولة.
create or replace function public.claim_president(p_code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare v_uid uuid := auth.uid(); v_hash text; v_role uuid; v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_code is null or char_length(p_code) < 12 then return false; end if;
  select hash into v_hash from president_secret;
  select id into v_role from roles where key = 'president';
  if v_hash is null or exists (select 1 from user_roles where user_id = v_uid and role_id = v_role) then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('president:' || v_uid::text, 0));
  delete from president_attempts where at < now() - interval '1 hour';
  if (select count(*) from president_attempts where user_id = v_uid) >= 10 then return false; end if;
  if crypt(p_code, v_hash) <> v_hash then
    insert into president_attempts (user_id) values (v_uid);
    return false;
  end if;
  insert into user_roles (user_id, role_id, granted_by) values (v_uid, v_role, v_uid)
  on conflict do nothing;
  select username into v_name from profiles where id = v_uid;
  insert into guild_positions (guild_slug, position_key, holder_name, user_id)
  values ('zero', 'programmer', v_name, v_uid)
  on conflict (guild_slug, position_key, holder_name) do update set user_id = excluded.user_id;
  perform log_audit('president_claimed', 'user', v_uid::text, '{}'::jsonb);
  return true;
end $$;
revoke execute on function public.claim_president(text) from public, anon;
grant execute on function public.claim_president(text) to authenticated;

-- 3) النرد اتشال: السيرفر يرفضه زي الواجهة، مش مخفي بس.
create or replace function public.settle_game(p_game text, p_bet bigint, p_payout bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint; v_profit bigint; v_max bigint;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_bet is null or p_bet < 1 or p_bet > 500 then raise exception 'invalid_amount'; end if;
  v_max := case p_game
    when 'blackjack' then p_bet * 5 / 2
    when 'guess' then p_bet * 8
    when 'slots' then p_bet * 20
    when 'wheel' then p_bet * 10
    else null end;
  if v_max is null or p_payout is null or p_payout < 0 or p_payout > v_max then
    raise exception 'invalid_amount';
  end if;
  select balance into v_balance from wallets where user_id = v_uid for update;
  if v_balance is null or v_balance < p_bet then raise exception 'insufficient_funds'; end if;
  select coalesce(sum(payout - bet), 0) into v_profit from game_results
    where user_id = v_uid and game in ('blackjack', 'guess', 'slots', 'wheel')
      and (created_at at time zone 'Africa/Cairo')::date = _cairo_today();
  if p_payout - p_bet > greatest(3000 - v_profit, 0) then
    raise exception 'daily_cap_reached';
  end if;
  update wallets set balance = balance - p_bet + p_payout, updated_at = now()
    where user_id = v_uid returning balance into v_balance;
  insert into game_results (user_id, game, bet, payout) values (v_uid, p_game, p_bet, p_payout);
  if p_payout <> p_bet then
    insert into transactions (from_user, to_user, amount, kind, note, created_by)
    values (case when p_payout < p_bet then v_uid end, case when p_payout > p_bet then v_uid end,
            abs(p_payout - p_bet), 'game', p_game, v_uid);
  end if;
  return v_balance;
end $$;
revoke execute on function public.settle_game(text, bigint, bigint) from public, anon;
grant execute on function public.settle_game(text, bigint, bigint) to authenticated;

-- 4) المناصب تتكتب من دالة التعيين بس، مش كتابة مباشرة على الجدول.
drop policy if exists guild_positions_write on public.guild_positions;
revoke insert, update, delete on public.guild_positions from anon, authenticated;
grant select on public.guild_positions to anon, authenticated;
