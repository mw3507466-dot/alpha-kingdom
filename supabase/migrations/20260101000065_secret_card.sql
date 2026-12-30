-- لعبة الكارت المخفية: رقم سري مشفر، واللعب من السيرفر.
create table if not exists public.secret_card (
  id int primary key default 1 check (id = 1),
  code_hash text,
  streaks jsonb not null default '{}'::jsonb,
  history jsonb not null default '[]'::jsonb
);
insert into public.secret_card (id) values (1) on conflict do nothing;
revoke all on public.secret_card from anon, authenticated;

create or replace function public.secret_card_set_code(p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select username into v_name from profiles where id = auth.uid();
  if v_name <> 'شارلوك' then raise exception 'not_allowed'; end if;
  if length(coalesce(p_code,'')) < 4 then raise exception 'short_code'; end if;
  update secret_card set code_hash = encode(sha256(p_code::bytea), 'hex') where id = 1;
  return true;
end $$;

create or replace function public.secret_card_play(p_code text, p_color text, p_bet bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_hash text; v_balance bigint; v_card text; v_streak int; v_pay bigint; v_hist jsonb;
begin
  if auth.uid() is null then raise exception 'login_first'; end if;
  select code_hash, history into v_hash, v_hist from secret_card where id = 1;
  if v_hash is null then return jsonb_build_object('need_code', true); end if;
  if encode(sha256(coalesce(p_code,'')::bytea), 'hex') <> v_hash then
    raise exception 'wrong_code';
  end if;
  if p_color not in ('red','blue') or p_bet < 10 or p_bet > 100000 then
    raise exception 'bad_bet';
  end if;
  select balance into v_balance from wallets where user_id = auth.uid() for update;
  if v_balance is null or v_balance < p_bet then raise exception 'no_balance'; end if;
  v_card := case when random() < 0.5 then 'red' else 'blue' end;
  select coalesce((streaks ->> auth.uid()::text)::int, 0) into v_streak
  from secret_card where id = 1;
  if v_card = p_color then
    v_streak := v_streak + 1;
    v_pay := p_bet * (1 + least(v_streak, 5));
    update wallets set balance = balance - p_bet + v_pay, updated_at = now()
    where user_id = auth.uid();
  else
    v_streak := 0; v_pay := 0;
    update wallets set balance = balance - p_bet, updated_at = now()
    where user_id = auth.uid();
  end if;
  v_hist := (jsonb_build_array(v_card) || v_hist);
  if jsonb_array_length(v_hist) > 10 then
    select jsonb_agg(x) into v_hist from (
      select x from jsonb_array_elements(v_hist) with ordinality as e(x, i)
      where i <= 10 order by i) s;
  end if;
  update secret_card set
    streaks = jsonb_set(streaks, array[auth.uid()::text], to_jsonb(v_streak)),
    history = v_hist
  where id = 1;
  select balance into v_balance from wallets where user_id = auth.uid();
  return jsonb_build_object('card', v_card, 'win', v_card = p_color,
    'pay', v_pay, 'streak', v_streak, 'balance', v_balance, 'history', v_hist);
end $$;

revoke all on function public.secret_card_set_code(text) from public, anon;
revoke all on function public.secret_card_play(text, text, bigint) from public, anon;
grant execute on function public.secret_card_set_code(text) to authenticated;
grant execute on function public.secret_card_play(text, text, bigint) to authenticated;
