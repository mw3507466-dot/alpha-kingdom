-- Fixes: prices, rewards and titles are decided by the database, not the browser;
-- casino payouts are validated and capped; push rounds no longer fail;
-- failed president claims are really counted; an empty nickname is allowed;
-- daily reward, refill and weekly halving now move the server wallet too.
-- Safe to run more than once.

create or replace function public._cairo_today() returns date
language sql stable as $$ select (now() at time zone 'Africa/Cairo')::date $$;

-- ---------- rewards ----------
create or replace function public.claim_reward(p_kind text, p_key text, p_amount bigint, p_title text default '')
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_today date := _cairo_today();
  v_week date := date_trunc('week', _cairo_today())::date;
  v_task text := split_part(p_key, ':', 1);
  v_amount bigint; v_stamp text; v_ok boolean; v_balance bigint;
  v_title text := ''; v_titles text[];
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  perform 1 from wallets where user_id = v_uid for update;

  if p_kind = 'task' then
    v_amount := case v_task when 'play_game' then 15 when 'visit_branch' then 10
      when 'read_news' then 10 when 'win_3' then 60 when 'transfer' then 30 end;
    v_stamp := v_task || ':' || case when v_task in ('win_3', 'transfer')
      then 'w-' || v_week::text else v_today::text end;
    -- visit_branch and read_news leave no trace in the database to check
    v_ok := case v_task
      when 'play_game' then exists (select 1 from game_results where user_id = v_uid
        and (created_at at time zone 'Africa/Cairo')::date = v_today)
      when 'win_3' then (select count(*) >= 3 from game_results where user_id = v_uid
        and payout > bet and (created_at at time zone 'Africa/Cairo')::date >= v_week)
      when 'transfer' then exists (select 1 from transactions where from_user = v_uid
        and kind = 'transfer' and (created_at at time zone 'Africa/Cairo')::date >= v_week)
      else true end;
  elsif p_kind = 'achievement' then
    v_stamp := p_key;
    v_amount := case p_key when 'first_game' then 20 when 'big_win' then 50
      when 'daily_3' then 40 when 'shopper' then 25 when 'rich' then 100 end;
    v_titles := case p_key when 'big_win' then array['المحظوظ', 'The Lucky One']
      when 'rich' then array['الغني', 'The Rich'] end;
    v_ok := case p_key
      when 'first_game' then exists (select 1 from game_results where user_id = v_uid)
      when 'big_win' then exists (select 1 from game_results where user_id = v_uid and payout - bet >= 100)
      when 'daily_3' then (select count(*) >= 3 from reward_claims where user_id = v_uid and kind = 'task')
      when 'shopper' then exists (select 1 from shop_purchases where user_id = v_uid)
      when 'rich' then (select balance >= 1000 from wallets where user_id = v_uid)
      else false end;
  end if;

  if v_amount is null or p_key is distinct from v_stamp then raise exception 'invalid_amount'; end if;
  if not coalesce(v_ok, false) then raise exception 'forbidden'; end if;
  if p_title = any(v_titles) then v_title := p_title; end if;

  insert into reward_claims (user_id, kind, claim_key, amount)
  values (v_uid, p_kind, v_stamp, v_amount) on conflict do nothing;
  if not found then raise exception 'already_claimed'; end if;
  update wallets set balance = balance + v_amount, updated_at = now()
    where user_id = v_uid returning balance into v_balance;
  insert into transactions (to_user, amount, kind, note, created_by)
  values (v_uid, v_amount, 'reward', p_kind || ':' || v_stamp, v_uid);
  if v_title <> '' then update profiles set title = v_title where id = v_uid; end if;
  return v_balance;
end $$;

-- ---------- shop ----------
create or replace function public.buy_shop_item(p_key text, p_price bigint, p_title text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_price bigint; v_titles text[]; v_balance bigint;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  v_price := case p_key when 'title_star' then 150 when 'title_shadow' then 300
    when 'title_crown' then 750 when 'frame_gold' then 200 when 'frame_fire' then 250
    when 'vip_week' then 500 end;
  v_titles := case p_key
    when 'title_star' then array['⭐ نجم المملكة', '⭐ Kingdom Star']
    when 'title_shadow' then array['🌑 ظل الإمبراطور', '🌑 Emperor Shadow']
    when 'title_crown' then array['👑 صاحب التاج الذهبي', '👑 Golden Crown']
    when 'frame_gold' then array['✦ الذهبي ✦', '✦ The Golden ✦']
    when 'frame_fire' then array['🔥 الناري 🔥', '🔥 The Fiery 🔥']
    when 'vip_week' then array['💎 VIP'] end;
  if v_price is null then raise exception 'invalid_amount'; end if;
  insert into shop_purchases (user_id, item_key, price)
  values (v_uid, p_key, v_price) on conflict do nothing;
  if not found then raise exception 'already_owned'; end if;
  update wallets set balance = balance - v_price, updated_at = now()
    where user_id = v_uid and balance >= v_price returning balance into v_balance;
  if v_balance is null then raise exception 'insufficient_funds'; end if;
  insert into transactions (from_user, amount, kind, note, created_by)
  values (v_uid, v_price, 'adjustment', 'shop:' || p_key, v_uid);
  update profiles set title = case when p_title = any(v_titles) then p_title else v_titles[1] end
    where id = v_uid;
  return v_balance;
end $$;

-- ---------- casino ----------
-- The dice still roll in the browser, so this limits cheating rather than
-- preventing it: only real payout values, and at most 3000 net profit a day.
create or replace function public.settle_game(p_game text, p_bet bigint, p_payout bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint; v_profit bigint; v_paid bigint;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_bet is null or p_bet < 1 or p_bet > 500 or p_payout is null then raise exception 'invalid_amount'; end if;
  if not coalesce(case p_game
      when 'blackjack' then p_payout in (0, p_bet, p_bet * 2, p_bet * 5 / 2)
      when 'dice' then p_payout in (0, p_bet, p_bet * 2)
      when 'guess' then p_payout in (0, p_bet * 8)
      when 'slots' then p_payout in (0, p_bet * 3 / 2, p_bet * 10, p_bet * 15, p_bet * 20)
      when 'wheel' then p_payout in (0, p_bet * 2, p_bet * 3, p_bet * 5, p_bet * 10)
    end, false) then raise exception 'invalid_amount'; end if;

  select balance into v_balance from wallets where user_id = v_uid for update;
  if v_balance is null or v_balance < p_bet then raise exception 'insufficient_funds'; end if;

  select coalesce(sum(payout - bet), 0) into v_profit from game_results
    where user_id = v_uid and game in ('blackjack', 'dice', 'guess', 'slots', 'wheel')
      and (created_at at time zone 'Africa/Cairo')::date = _cairo_today();
  v_paid := least(p_payout, p_bet + greatest(3000 - v_profit, 0));

  update wallets set balance = balance - p_bet + v_paid, updated_at = now()
    where user_id = v_uid returning balance into v_balance;
  insert into game_results (user_id, game, bet, payout) values (v_uid, p_game, p_bet, v_paid);
  -- a push moves no points, so it has no transaction line
  if v_paid <> p_bet then
    insert into transactions (from_user, to_user, amount, kind, note, created_by)
    values (case when v_paid < p_bet then v_uid end, case when v_paid > p_bet then v_uid end,
            abs(v_paid - p_bet), 'game', p_game, v_uid);
  end if;
  return v_balance;
end $$;

-- ---------- president claim: a raise would roll back the failure log ----------
create or replace function public.claim_president(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_role uuid; v_tries int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform pg_advisory_xact_lock(hashtextextended('president:' || auth.uid()::text, 0));
  select count(*) into v_tries from administration_audit_logs
    where actor_id = auth.uid() and action = 'president_claim_failed'
      and created_at > now() - interval '1 hour';
  if v_tries >= 10 then return false; end if;
  if encode(sha256(convert_to(coalesce(p_code, ''), 'UTF8')), 'hex')
       <> 'c2e735b96c517d18ec06edb8b1a1c0cacdc16c1ba147d62f210654600fa07187' then
    perform log_audit('president_claim_failed', 'user', auth.uid()::text, '{}'::jsonb);
    return false;
  end if;
  select id into v_role from roles where key = 'president';
  insert into user_roles (user_id, role_id, granted_by) values (auth.uid(), v_role, auth.uid())
  on conflict do nothing;
  perform log_audit('president_claimed', 'user', auth.uid()::text, '{}'::jsonb);
  return true;
end $$;

-- ---------- daily reward, refill, weekly halving ----------
create table if not exists public.daily_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  streak int not null default 0,
  shields int not null default 0,
  last_claim date,
  refill_date date,
  halving_week date
);
alter table public.daily_state enable row level security;
revoke all on public.daily_state from anon, authenticated;

create or replace function public.claim_daily() returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_today date := _cairo_today();
  s daily_state%rowtype; v_streak int := 1; v_shields int; v_reward bigint; v_balance bigint;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  insert into daily_state (user_id) values (v_uid) on conflict do nothing;
  select * into s from daily_state where user_id = v_uid for update;
  if s.last_claim = v_today then
    select balance into v_balance from wallets where user_id = v_uid;
    return v_balance;
  end if;
  v_shields := s.shields;
  if v_today - s.last_claim = 1 then
    v_streak := s.streak + 1;
  elsif v_today - s.last_claim = 2 and v_shields > 0 then
    v_streak := s.streak + 1; v_shields := v_shields - 1;
  end if;
  if v_streak % 7 = 0 and v_shields < 2 then v_shields := v_shields + 1; end if;
  v_reward := (array[10, 15, 20, 25, 30, 40, 75])[((v_streak - 1) % 7) + 1];
  update daily_state set streak = v_streak, shields = v_shields, last_claim = v_today where user_id = v_uid;
  update wallets set balance = balance + v_reward, updated_at = now()
    where user_id = v_uid returning balance into v_balance;
  insert into transactions (to_user, amount, kind, note, created_by)
  values (v_uid, v_reward, 'reward', 'daily', v_uid);
  return v_balance;
end $$;

create or replace function public.claim_refill() returns bigint
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint; v_last date;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  select balance into v_balance from wallets where user_id = v_uid for update;
  insert into daily_state (user_id) values (v_uid) on conflict do nothing;
  select refill_date into v_last from daily_state where user_id = v_uid;
  if v_balance >= 5 or v_last = _cairo_today() then return v_balance; end if;
  update daily_state set refill_date = _cairo_today() where user_id = v_uid;
  update wallets set balance = 100, updated_at = now() where user_id = v_uid;
  insert into transactions (to_user, amount, kind, note, created_by)
  values (v_uid, 100 - v_balance, 'reward', 'refill', v_uid);
  return 100;
end $$;

create or replace function public.apply_halving() returns bigint
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint; v_next bigint;
  v_week date := date_trunc('week', _cairo_today())::date;
begin
  if v_uid is null then raise exception 'forbidden'; end if;
  select balance into v_balance from wallets where user_id = v_uid for update;
  if v_balance is null or v_balance <= 1000 then return v_balance; end if;
  insert into daily_state (user_id) values (v_uid) on conflict do nothing;
  update daily_state set halving_week = v_week
    where user_id = v_uid and halving_week is distinct from v_week;
  if not found then return v_balance; end if;
  v_next := 1000 + (v_balance - 1000) / 2;
  if v_next < v_balance then
    update wallets set balance = v_next, updated_at = now() where user_id = v_uid;
    insert into transactions (from_user, amount, kind, note, created_by)
    values (v_uid, v_balance - v_next, 'adjustment', 'weekly halving', v_uid);
  end if;
  return v_next;
end $$;

revoke execute on function public._cairo_today() from public, anon, authenticated;
revoke execute on function public.claim_daily(), public.claim_refill(), public.apply_halving() from public, anon;
grant execute on function public.claim_daily(), public.claim_refill(), public.apply_halving() to authenticated;

-- ---------- signup: nickname is optional on the form ----------
do $$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.handle_new_user()'::regprocedure);
  v_def := replace(v_def,
    'trim(coalesce(new.raw_user_meta_data->>''anime_nickname'', ''''))',
    'coalesce(nullif(trim(new.raw_user_meta_data->>''anime_nickname''), ''''), left(trim(new.raw_user_meta_data->>''username''), 40), '''')');
  if position('nullif' in v_def) = 0 then raise exception 'handle_new_user not patched'; end if;
  execute v_def;
end $$;

-- The shared president password is switched off: its fingerprint was public.
-- The owner is appointed once from the SQL editor with bootstrap_founder().
revoke execute on function public.claim_president(text) from public, anon, authenticated;
