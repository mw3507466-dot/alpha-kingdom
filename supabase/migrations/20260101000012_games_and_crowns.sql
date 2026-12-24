-- Casino games (virtual points) and the top crowns: Emperor and Founder.

-- the first schema only allowed levels up to 8
alter table public.rank_definitions drop constraint if exists rank_definitions_level_check;
alter table public.rank_definitions add constraint rank_definitions_level_check
  check (level between 1 and 10);

insert into public.rank_definitions (level, name_en, name_ar) values
  (9, 'Emperor', 'الإمبراطور'),
  (10, 'Founder', 'المؤسس')
on conflict (level) do update set name_en = excluded.name_en, name_ar = excluded.name_ar;

create table if not exists public.game_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  game text not null check (game in ('blackjack','dice','guess','slots','wheel')),
  bet bigint not null check (bet between 1 and 500),
  payout bigint not null check (payout >= 0),
  created_at timestamptz not null default now()
);
create index if not exists game_results_user_idx on public.game_results (user_id, created_at desc);
alter table public.game_results enable row level security;
grant select on public.game_results to authenticated;
drop policy if exists game_results_read on public.game_results;
create policy game_results_read on public.game_results for select to authenticated
  using (user_id = auth.uid() or has_permission('wallets.view'));

-- game rounds land in the wallet history too
alter table public.transactions drop constraint if exists transactions_kind_check;
alter table public.transactions add constraint transactions_kind_check
  check (kind in ('transfer','reward','adjustment','salary','game'));

-- settle one round: take the bet, pay the payout, keep a record
create or replace function public.settle_game(p_game text, p_bet bigint, p_payout bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint;
begin
  if v_uid is null then raise exception 'forbidden'; end if;
  if p_game not in ('blackjack','dice','guess','slots','wheel') then raise exception 'invalid_game'; end if;
  if p_bet < 1 or p_bet > 500 or p_payout < 0 or p_payout > p_bet * 25 then
    raise exception 'invalid_amount';
  end if;
  perform 1 from wallets where user_id = v_uid for update;
  update wallets set balance = balance - p_bet + p_payout, updated_at = now()
    where user_id = v_uid and balance >= p_bet
    returning balance into v_balance;
  if v_balance is null then raise exception 'insufficient_funds'; end if;
  insert into game_results (user_id, game, bet, payout) values (v_uid, p_game, p_bet, p_payout);
  insert into transactions (from_user, to_user, amount, kind, note, created_by)
  values (case when p_payout < p_bet then v_uid end,
          case when p_payout > p_bet then v_uid end,
          greatest(abs(p_payout - p_bet), 1), 'game', p_game, v_uid);
  return v_balance;
end $$;
grant execute on function public.settle_game(text, bigint, bigint) to authenticated;

-- crowns earn more: founder salary x3, emperor x2
create or replace function public._pay_salary(p_user uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_amount bigint; v_mult int := 1;
begin
  select salary into v_amount from profiles
  where id = p_user and status = 'active' and salary > 0
    and (last_salary_at is null or last_salary_at < now() - interval '7 days')
  for update;
  if v_amount is null then return false; end if;
  select case when bool_or(r.key = 'founder') then 3
              when bool_or(r.key = 'emperor') then 2 else 1 end
    into v_mult
    from user_roles ur join roles r on r.id = ur.role_id where ur.user_id = p_user;
  v_amount := v_amount * coalesce(v_mult, 1);
  update wallets set balance = balance + v_amount, updated_at = now() where user_id = p_user;
  insert into transactions (to_user, amount, kind, note)
  values (p_user, v_amount, 'salary', 'weekly salary');
  update profiles set last_salary_at = now() where id = p_user;
  perform push_notification(p_user, 'salary_paid', jsonb_build_object('amount', v_amount));
  return true;
end $$;
revoke execute on function public._pay_salary(uuid) from public, anon, authenticated;
