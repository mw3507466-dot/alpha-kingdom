-- إصلاحات المراجعة الشاملة 2026-12-27. ما يتنفذش غير بموافقة محمد.

-- 1) مكسب الكازينو لازم يكون قيمة لعبة حقيقية، مش أي رقم لحد السقف.
create or replace function public.settle_game(p_game text, p_bet bigint, p_payout bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint; v_profit bigint; v_ok boolean;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_bet is null or p_bet < 1 or p_bet > 500 or p_payout is null then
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

-- 2) كلمة سر الرئيس: حساب نشط بس، ومن غير زرع منصب مبرمج اتشال.
create or replace function public.claim_president(p_code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare v_uid uuid := auth.uid(); v_hash text; v_role uuid;
begin
  if v_uid is null or not is_active_member() then return false; end if;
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
  perform log_audit('president_claimed', 'user', v_uid::text, '{}'::jsonb);
  return true;
end $$;
revoke execute on function public.claim_president(text) from public, anon;
grant execute on function public.claim_president(text) to authenticated;

-- 3) ألعاب المهارة: حساب نشط، واليوم بتوقيت القاهرة زي باقي الدوال.
create or replace function public.settle_skill_game(p_game text, p_score bigint, p_reward bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint; v_today_total bigint; v_today_tries bigint;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_game not in ('penalty', 'target', 'memory', 'reaction', 'dodge') then
    raise exception 'invalid_game';
  end if;
  if p_score is null or p_score < 0 or p_score > 2000
     or p_reward is null or p_reward < 0 or p_reward > 60 then
    raise exception 'invalid_amount';
  end if;
  perform 1 from wallets where user_id = v_uid for update;
  select coalesce(sum(payout), 0), count(*) into v_today_total, v_today_tries
    from game_results where user_id = v_uid and game = p_game
      and (created_at at time zone 'Africa/Cairo')::date = _cairo_today();
  if v_today_tries >= 5 then raise exception 'daily_attempts_used'; end if;
  select coalesce(sum(payout), 0) into v_today_total
    from game_results where user_id = v_uid
      and game in ('penalty', 'target', 'memory', 'reaction', 'dodge')
      and (created_at at time zone 'Africa/Cairo')::date = _cairo_today();
  if v_today_total + p_reward > 300 then raise exception 'daily_cap_reached'; end if;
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

-- 4) مناصب المبرمج ما ترجعش، والمنصب لازم يكون في قسم موجود.
do $$
declare v_def text := pg_get_functiondef('public.set_guild_position(text,text,text,boolean,boolean)'::regprocedure);
begin
  if position('programmer_positions_removed' in v_def) = 0 then
    v_def := replace(v_def,
      'if position_rank_order(p_position_key) is null then raise exception ''invalid_position''; end if;',
      'if p_position_key in (''programmer'', ''vice_programmer'') then raise exception ''programmer_positions_removed''; end if;'
      || ' if position_rank_order(p_position_key) is null then raise exception ''invalid_position''; end if;'
      || ' if not exists (select 1 from guilds where slug = p_guild_slug and not is_archived) then raise exception ''invalid_guild''; end if;');
    if position('programmer_positions_removed' in v_def) = 0 then
      raise exception 'set_guild_position not patched';
    end if;
    execute v_def;
  end if;
end $$;

-- 5) البلاغ ما يديرهوش المبلَّغ عنه ولا اللي بلّغ.
create or replace function public.update_report(p_id uuid, p_status text, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
declare v_reporter uuid; v_reported uuid;
begin
  if not has_permission('reports.manage') or not is_active_member() then
    raise exception 'forbidden';
  end if;
  select reporter_id, reported_user_id into v_reporter, v_reported
    from reports where id = p_id for update;
  if not found then raise exception 'report_not_found'; end if;
  if auth.uid() in (v_reporter, v_reported) then raise exception 'conflict_of_interest'; end if;
  update reports set status = p_status, resolution_notes = p_notes,
    assigned_to = coalesce(assigned_to, auth.uid()),
    resolved_at = case when p_status in ('accepted','rejected','closed') then now() else null end
    where id = p_id;
  perform log_audit('report_updated', 'report', p_id::text, jsonb_build_object('status', p_status));
end $$;
revoke execute on function public.update_report(uuid, text, text) from public, anon;
grant execute on function public.update_report(uuid, text, text) to authenticated;

-- 6) رتبة الرئيس ما تتاخدش من طلب رتبة ولا تعيين عادي، ومفيش تعيين نفس.
do $$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.request_rank(uuid,text)'::regprocedure);
  if position('rank_too_high' in v_def) = 0 then
    v_def := replace(v_def,
      'if v_new is null or v_new <= v_cur then raise exception ''invalid_rank''; end if;',
      'if v_new is null or v_new <= v_cur then raise exception ''invalid_rank''; end if;'
      || ' if v_new >= 10 then raise exception ''rank_too_high''; end if;');
    if position('rank_too_high' in v_def) = 0 then raise exception 'request_rank not patched'; end if;
    execute v_def;
  end if;
  v_def := pg_get_functiondef('public.admin_assign_rank(uuid,uuid,text)'::regprocedure);
  if position('rank_too_high' in v_def) = 0 then
    v_def := replace(v_def,
      'if not has_permission(''ranks.assign'') then raise exception ''forbidden''; end if;',
      'if not has_permission(''ranks.assign'') or not is_active_member() then raise exception ''forbidden''; end if;'
      || ' if p_user = auth.uid() then raise exception ''cannot_assign_self''; end if;'
      || ' if exists (select 1 from rank_definitions where id = p_rank and level >= 10)'
      || '    and not is_protected_admin(auth.uid()) then raise exception ''rank_too_high''; end if;');
    if position('rank_too_high' in v_def) = 0 then raise exception 'admin_assign_rank not patched'; end if;
    execute v_def;
  end if;
end $$;
