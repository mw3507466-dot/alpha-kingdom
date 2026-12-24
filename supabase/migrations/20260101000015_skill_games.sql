-- Skill games pay by performance, with a daily cap in the database too.

alter table public.game_results drop constraint if exists game_results_game_check;
alter table public.game_results add constraint game_results_game_check
  check (game in (
    'blackjack', 'dice', 'guess', 'slots', 'wheel',
    'penalty', 'target', 'memory', 'reaction', 'dodge'
  ));

alter table public.game_results drop constraint if exists game_results_bet_check;
alter table public.game_results add constraint game_results_bet_check
  check (bet between 0 and 500);

alter table public.game_results
  add column if not exists score bigint not null default 0 check (score >= 0);

create or replace function public.settle_skill_game(
  p_game text,
  p_score bigint,
  p_reward bigint
)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_balance bigint;
  v_today_total bigint;
  v_today_tries bigint;
begin
  if v_uid is null then raise exception 'forbidden'; end if;
  if p_game not in ('penalty', 'target', 'memory', 'reaction', 'dodge') then
    raise exception 'invalid_game';
  end if;
  if p_score < 0 or p_score > 2000 or p_reward < 0 or p_reward > 60 then
    raise exception 'invalid_amount';
  end if;

  perform 1 from wallets where user_id = v_uid for update;

  select coalesce(sum(payout), 0), count(*)
    into v_today_total, v_today_tries
    from game_results
   where user_id = v_uid
     and game = p_game
     and created_at >= date_trunc('day', now());

  if v_today_tries >= 5 then
    raise exception 'daily_attempts_used';
  end if;

  select coalesce(sum(payout), 0)
    into v_today_total
    from game_results
   where user_id = v_uid
     and game in ('penalty', 'target', 'memory', 'reaction', 'dodge')
     and created_at >= date_trunc('day', now());

  if v_today_total + p_reward > 300 then
    raise exception 'daily_cap_reached';
  end if;

  update wallets
     set balance = balance + p_reward,
         updated_at = now()
   where user_id = v_uid
   returning balance into v_balance;

  if v_balance is null then raise exception 'wallet_missing'; end if;

  insert into game_results (user_id, game, bet, payout, score)
  values (v_uid, p_game, 0, p_reward, p_score);

  if p_reward > 0 then
    insert into transactions (to_user, amount, kind, note, created_by)
    values (v_uid, p_reward, 'game', p_game, v_uid);
  end if;

  return v_balance;
end $$;

grant execute on function public.settle_skill_game(text, bigint, bigint) to authenticated;
