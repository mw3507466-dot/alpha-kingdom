-- Stop exposing member emails through username lookup.
revoke execute on function public.resolve_login_email(text) from anon, authenticated;

-- Casino outcome is decided on the server, not by the player's device.
create or replace function public.settle_game(p_game text, p_bet bigint, p_payout bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint; v_profit bigint; v_paid bigint; r double precision := random();
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_bet is null or p_bet < 1 or p_bet > 500 then raise exception 'invalid_amount'; end if;
  v_paid := case p_game
    when 'blackjack' then case when r < 0.42 then 0 when r < 0.50 then p_bet when r < 0.92 then p_bet * 2 else p_bet * 5 / 2 end
    when 'dice' then case when r < 0.55 then 0 when r < 0.65 then p_bet else p_bet * 2 end
    when 'guess' then case when r < 0.90 then 0 else p_bet * 8 end
    when 'slots' then case when r < 0.70 then 0 when r < 0.85 then p_bet * 3 / 2 when r < 0.95 then p_bet * 10 when r < 0.99 then p_bet * 15 else p_bet * 20 end
    when 'wheel' then case when r < 0.60 then 0 when r < 0.80 then p_bet * 2 when r < 0.92 then p_bet * 3 when r < 0.98 then p_bet * 5 else p_bet * 10 end
    else null end;
  if v_paid is null then raise exception 'invalid_amount'; end if;
  select balance into v_balance from wallets where user_id = v_uid for update;
  if v_balance is null or v_balance < p_bet then raise exception 'insufficient_funds'; end if;
  select coalesce(sum(payout - bet), 0) into v_profit from game_results
    where user_id = v_uid and game in ('blackjack', 'dice', 'guess', 'slots', 'wheel')
      and (created_at at time zone 'Africa/Cairo')::date = _cairo_today();
  v_paid := least(v_paid, p_bet + greatest(3000 - v_profit, 0));
  update wallets set balance = balance - p_bet + v_paid, updated_at = now()
    where user_id = v_uid returning balance into v_balance;
  insert into game_results (user_id, game, bet, payout) values (v_uid, p_game, p_bet, v_paid);
  if v_paid <> p_bet then
    insert into transactions (from_user, to_user, amount, kind, note, created_by)
    values (case when v_paid < p_bet then v_uid end, case when v_paid > p_bet then v_uid end,
            abs(v_paid - p_bet), 'game', p_game, v_uid);
  end if;
  return v_balance;
end $$;
grant execute on function public.settle_game(text, bigint, bigint) to authenticated;
