-- Stop exposing member emails through username lookup.
revoke execute on function public.resolve_login_email(text) from public, anon, authenticated;

-- Casino payout is validated on the server: per-game maximum multiplier
-- and a daily profit cap, so a forged request cannot mint coins freely.
create or replace function public.settle_game(p_game text, p_bet bigint, p_payout bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint; v_profit bigint; v_max bigint;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_bet is null or p_bet < 1 or p_bet > 500 then raise exception 'invalid_amount'; end if;
  v_max := case p_game
    when 'blackjack' then p_bet * 5 / 2
    when 'dice' then p_bet * 2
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
    where user_id = v_uid and game in ('blackjack', 'dice', 'guess', 'slots', 'wheel')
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
grant execute on function public.settle_game(text, bigint, bigint) to authenticated;
