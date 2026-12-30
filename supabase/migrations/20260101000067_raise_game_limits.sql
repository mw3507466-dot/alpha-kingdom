-- رفع حدود الألعاب: الرهان 800، مكسب الكازينو 5000 في اليوم،
-- ألعاب المهارة 500 في اليوم، و8 محاولات بمكسب لكل لعبة.

alter table public.game_results drop constraint if exists game_results_bet_check;
alter table public.game_results add constraint game_results_bet_check
  check (bet between 0 and 800);

create or replace function public.settle_game(p_game text, p_bet bigint, p_payout bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint; v_profit bigint; v_ok boolean;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_bet is null or p_bet < 1 or p_bet > 800 or p_payout is null then
    raise exception 'invalid_amount';
  end if;
  v_ok := case p_game
    when 'blackjack' then p_payout in (0, p_bet, p_bet * 2, floor(p_bet * 2.5)::bigint)
    when 'guess' then p_payout in (0, p_bet * 8)
    when 'slots' then p_payout in (0, floor(p_bet * 1.5)::bigint, p_bet * 10, p_bet * 15, p_bet * 20)
    when 'wheel' then p_payout in (0, p_bet * 2, p_bet * 3, p_bet * 5, p_bet * 10)
    else false end;
  if not v_ok then raise exception 'invalid_amount'; end if;
  select balance into v_balance from wallets where user_id = v_uid for update;
  if v_balance is null or v_balance < p_bet then raise exception 'insufficient_funds'; end if;
  select coalesce(sum(payout - bet), 0) into v_profit from game_results
    where user_id = v_uid and game in ('blackjack', 'guess', 'slots', 'wheel')
      and (created_at at time zone 'Africa/Cairo')::date = _cairo_today();
  if p_payout - p_bet > greatest(5000 - v_profit, 0) then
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

create or replace function public.settle_skill_game(p_game text, p_score bigint, p_reward bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint; v_today_total bigint; v_today_tries bigint;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_game not in ('penalty', 'target', 'memory', 'reaction', 'dodge',
                    'math', 'sequence', 'typing') then
    raise exception 'invalid_game';
  end if;
  if p_score is null or p_score < 0 or p_score > 2000
     or p_reward is null or p_reward < 0 or p_reward > 60 then
    raise exception 'invalid_amount';
  end if;
  perform 1 from wallets where user_id = v_uid for update;
  select count(*) into v_today_tries
    from game_results where user_id = v_uid and game = p_game
      and (created_at at time zone 'Africa/Cairo')::date = _cairo_today();
  if v_today_tries >= 8 then raise exception 'daily_attempts_used'; end if;
  select coalesce(sum(payout), 0) into v_today_total
    from game_results where user_id = v_uid
      and game in ('penalty', 'target', 'memory', 'reaction', 'dodge',
                   'math', 'sequence', 'typing')
      and (created_at at time zone 'Africa/Cairo')::date = _cairo_today();
  if v_today_total + p_reward > 500 then raise exception 'daily_cap_reached'; end if;
  update wallets set balance = balance + p_reward, updated_at = now()
    where user_id = v_uid returning balance into v_balance;
  if v_balance is null then raise exception 'wallet_missing'; end if;
  insert into game_results (user_id, game, bet, payout, score)
  values (v_uid, p_game, 0, p_reward, p_score);
  if p_reward > 0 then
    insert into transactions (to_user, amount, kind, note, created_by)
    values (v_uid, p_reward, 'game', p_game, v_uid);
  end if;
  return v_balance;
end $$;
revoke execute on function public.settle_skill_game(text, bigint, bigint) from public, anon;
grant execute on function public.settle_skill_game(text, bigint, bigint) to authenticated;
