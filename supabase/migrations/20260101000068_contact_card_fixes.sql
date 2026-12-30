-- إصلاح رقم التواصل ولعبة الكارت المخفية.
revoke select (contact) on public.profiles from anon, authenticated;

create or replace function public.get_profile_contact(p_user uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_contact text; v_price bigint;
begin
  if v_uid is null then return null; end if;
  select nullif(trim(coalesce(contact,'')),''), coalesce(talk_price,5000)
    into v_contact, v_price from profiles where id = p_user and status <> 'banned';
  if v_contact is null then return null; end if;
  if v_uid = p_user or v_price = 0
     or exists (select 1 from talk_contacts where user_id = v_uid and target_id = p_user)
     or exists (select 1 from user_roles ur join roles r on r.id = ur.role_id
                where ur.user_id = p_user and r.key in ('founder','president','vice_founder'))
     or not exists (select 1 from user_roles ur join roles r on r.id = ur.role_id
                where ur.user_id = p_user and r.key in (
                  'founder','president','vice_founder','kingdom_founder','vice_kingdom_founder',
                  'emperor','vice_emperor','lord','vice_lord','marquis','vice_marquis',
                  'gorosei','dream_lord','vice_gorosei','count','vice_counts','yonko',
                  'quincy','sinoso','king','vice_kings','princes','vice_princes','admiral'))
  then return v_contact; end if;
  return null;
end $$;
revoke all on function public.get_profile_contact(uuid) from public, anon;
grant execute on function public.get_profile_contact(uuid) to authenticated;

-- الكارت: مكسب ضعفين، رهان لحد 800، وحد يومي مشترك 5000.
alter table public.secret_card add column if not exists owner_id uuid;
update public.secret_card set owner_id = (select id from profiles where username = 'شارلوك' limit 1), code_hash = null where id = 1;
create table if not exists public.secret_card_attempts (
  user_id uuid not null, created_at timestamptz not null default now());
revoke all on public.secret_card_attempts from anon, authenticated;

-- game_results يقبل secret_card من غير شيل القيم القديمة.
do $$
declare v_def text;
begin
  select pg_get_constraintdef(oid) into v_def from pg_constraint
  where conrelid = 'public.game_results'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%game%' limit 1;
  if v_def is not null and v_def not like '%secret_card%' then
    execute 'alter table public.game_results drop constraint ' ||
      (select conname from pg_constraint where conrelid = 'public.game_results'::regclass
       and pg_get_constraintdef(oid) = v_def limit 1);
    execute 'alter table public.game_results add constraint game_results_game_check check ' ||
      replace(v_def, 'CHECK ', '') ;
  end if;
exception when others then null;
end $$;
alter table public.game_results drop constraint if exists game_results_game_check;
alter table public.game_results add constraint game_results_game_check
  check (game in ('blackjack','guess','slots','wheel','penalty','target','memory',
                  'reaction','dodge','math','sequence','typing','secret_card'));

create or replace function public.secret_card_set_code(p_code text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare v_owner uuid;
begin
  select owner_id into v_owner from secret_card where id = 1;
  if auth.uid() is distinct from v_owner then raise exception 'not_allowed'; end if;
  if length(coalesce(p_code,'')) < 8 then raise exception 'short_code'; end if;
  update secret_card set code_hash = crypt(p_code, gen_salt('bf')) where id = 1;
  return true;
end $$;

create or replace function public.secret_card_play(p_code text, p_color text, p_bet bigint)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_hash text; v_balance bigint; v_card text; v_pay bigint; v_hist jsonb; v_profit bigint; v_tries int;
begin
  if auth.uid() is null or not is_active_member() then raise exception 'forbidden'; end if;
  select code_hash, history into v_hash, v_hist from secret_card where id = 1;
  if v_hash is null then return jsonb_build_object('need_code', true); end if;
  if crypt(coalesce(p_code,''), v_hash) <> v_hash then
    select count(*) into v_tries from secret_card_attempts
    where user_id = auth.uid() and created_at > now() - interval '1 hour';
    if v_tries >= 10 then return jsonb_build_object('wrong_code', true, 'locked', true); end if;
    insert into secret_card_attempts (user_id) values (auth.uid());
    return jsonb_build_object('wrong_code', true);
  end if;
  if p_color not in ('red','blue') or p_bet < 10 or p_bet > 800 then
    raise exception 'bad_bet';
  end if;
  select coalesce(sum(payout - bet),0) into v_profit from game_results
  where user_id = auth.uid()
    and game in ('blackjack','guess','slots','wheel','secret_card')
    and (created_at at time zone 'Africa/Cairo')::date = _cairo_today();
  if v_profit + p_bet > 5000 then raise exception 'daily_cap_reached'; end if;
  select balance into v_balance from wallets where user_id = auth.uid() for update;
  if v_balance is null or v_balance < p_bet then raise exception 'no_balance'; end if;
  v_card := case when random() < 0.5 then 'red' else 'blue' end;
  v_pay := case when v_card = p_color then p_bet * 2 else 0 end;
  update wallets set balance = balance - p_bet + v_pay, updated_at = now()
  where user_id = auth.uid() returning balance into v_balance;
  insert into game_results (user_id, game, bet, payout) values (auth.uid(), 'secret_card', p_bet, v_pay);
  insert into transactions (from_user, to_user, amount, kind, note, created_by)
  values (case when v_pay < p_bet then auth.uid() end,
          case when v_pay > p_bet then auth.uid() end,
          abs(v_pay - p_bet), 'game', 'secret_card', auth.uid());
  v_hist := (jsonb_build_array(v_card) || v_hist);
  if jsonb_array_length(v_hist) > 10 then
    select jsonb_agg(x) into v_hist from (
      select x from jsonb_array_elements(v_hist) with ordinality as e(x,i)
      where i <= 10 order by i) s;
  end if;
  update secret_card set history = v_hist where id = 1;
  return jsonb_build_object('card', v_card, 'win', v_card = p_color,
    'pay', v_pay, 'balance', v_balance, 'history', v_hist);
end $$;
revoke all on function public.secret_card_set_code(text) from public, anon;
revoke all on function public.secret_card_play(text, text, bigint) from public, anon;
grant execute on function public.secret_card_set_code(text) to authenticated;
grant execute on function public.secret_card_play(text, text, bigint) to authenticated;

-- settle_game يحسب secret_card في الحد اليومي.
do $$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.settle_game(text,bigint,bigint)'::regprocedure);
  v_def := replace(v_def, '''blackjack'', ''guess'', ''slots'', ''wheel''',
                   '''blackjack'', ''guess'', ''slots'', ''wheel'', ''secret_card''');
  execute v_def;
end $$;
