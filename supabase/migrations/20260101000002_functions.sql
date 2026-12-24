-- Alpha Kingdom: security helpers and server-side business logic

-- ---------- helpers ----------
create or replace function public.has_permission(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles ur
    join role_permissions rp on rp.role_id = ur.role_id
    where ur.user_id = auth.uid() and rp.permission_key = p_key);
$$;

-- Lowest role level held by a user (0 = Founder). 1000 = no role.
create or replace function public.role_level_of(p_user uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(min(r.level), 1000) from user_roles ur join roles r on r.id = ur.role_id where ur.user_id = p_user;
$$;

create or replace function public.is_founder(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select role_level_of(p_user) = 0;
$$;

create or replace function public.is_active_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'active')
  and not exists (
    select 1 from bans b where b.user_id = auth.uid() and b.lifted_at is null
      and b.starts_at <= now() and (b.expires_at is null or b.expires_at > now()));
$$;

create or replace function public.is_guild_admiral(p_guild uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from guild_leaders where guild_id = p_guild and user_id = auth.uid() and is_active);
$$;

create or replace function public.log_audit(p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into administration_audit_logs (actor_id, action, target_type, target_id, details)
  values (auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;
revoke execute on function public.log_audit(text, text, text, jsonb) from public, anon, authenticated;

create or replace function public.push_notification(p_user uuid, p_type text, p_params jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, type, params) values (p_user, p_type, coalesce(p_params, '{}'::jsonb));
$$;
revoke execute on function public.push_notification(uuid, text, jsonb) from public, anon, authenticated;

-- ---------- registration ----------
-- Profile + wallet are created from auth metadata. New users never receive any role.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_username text := trim(coalesce(new.raw_user_meta_data->>'username', ''));
  v_nick text := trim(coalesce(new.raw_user_meta_data->>'anime_nickname', ''));
  v_guild uuid;
  v_lang text := coalesce(new.raw_user_meta_data->>'language', 'ar');
  v_rank uuid;
begin
  if v_username !~ '^[A-Za-z0-9_]{3,24}$' then raise exception 'invalid_username'; end if;
  if char_length(v_nick) < 1 or char_length(v_nick) > 40 then raise exception 'invalid_nickname'; end if;
  if exists (select 1 from profiles where lower(username) = lower(v_username)) then raise exception 'username_taken'; end if;
  if v_lang not in ('ar','en') then v_lang := 'ar'; end if;
  begin v_guild := (new.raw_user_meta_data->>'guild_id')::uuid; exception when others then v_guild := null; end;
  if v_guild is null or not exists (select 1 from guilds where id = v_guild and not is_archived) then
    raise exception 'invalid_guild';
  end if;
  select id into v_rank from rank_definitions where level = 1;
  insert into profiles (id, username, anime_nickname, guild_id, rank_id, language)
  values (new.id, v_username, v_nick, v_guild, v_rank, v_lang);
  insert into wallets (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Public, anonymous-safe username availability check (returns only a boolean; no directory exposed).
create or replace function public.is_username_available(p_username text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from profiles where lower(username) = lower(trim(p_username)));
$$;
grant execute on function public.is_username_available(text) to anon, authenticated;

-- ---------- founder bootstrap (run manually in the SQL editor; not callable from the client) ----------
create or replace function public.bootstrap_founder(p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_role uuid;
begin
  select id into v_role from roles where key = 'founder';
  if exists (select 1 from user_roles where role_id = v_role) then raise exception 'founder_already_exists'; end if;
  select id into v_user from auth.users where lower(email) = lower(p_email);
  if v_user is null then raise exception 'user_not_found: register this email on the site first'; end if;
  insert into user_roles (user_id, role_id, granted_by) values (v_user, v_role, v_user);
  insert into administration_audit_logs (actor_id, action, target_type, target_id) values (v_user, 'founder_bootstrap', 'user', v_user::text);
end $$;
revoke execute on function public.bootstrap_founder(text) from public, anon, authenticated;

-- ---------- economy ----------
create or replace function public.transfer_funds(p_recipient_username text, p_amount bigint, p_idempotency_key text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_to uuid; v_tx uuid; v_from_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not is_active_member() then raise exception 'account_restricted'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) < 8 then raise exception 'idempotency_required'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_idempotency_key, 0));
  select transaction_id into v_tx from transaction_idempotency where user_id = v_uid and key = p_idempotency_key;
  if found then return v_tx; end if;

  select id into v_to from profiles where lower(username) = lower(trim(p_recipient_username)) and status = 'active';
  if v_to is null then raise exception 'recipient_not_found'; end if;
  if v_to = v_uid then raise exception 'self_transfer'; end if;

  perform 1 from wallets where user_id in (v_uid, v_to) order by user_id for update;
  update wallets set balance = balance - p_amount, updated_at = now() where user_id = v_uid and balance >= p_amount;
  if not found then raise exception 'insufficient_funds'; end if;
  update wallets set balance = balance + p_amount, updated_at = now() where user_id = v_to;

  insert into transactions (from_user, to_user, amount, kind, created_by)
  values (v_uid, v_to, p_amount, 'transfer', v_uid) returning id into v_tx;
  insert into transaction_idempotency (user_id, key, transaction_id) values (v_uid, p_idempotency_key, v_tx);

  select username into v_from_name from profiles where id = v_uid;
  perform push_notification(v_to, 'transfer_received', jsonb_build_object('from', v_from_name, 'amount', p_amount));
  return v_tx;
end $$;
grant execute on function public.transfer_funds(text, bigint, text) to authenticated;

create or replace function public.admin_adjust_balance(p_user uuid, p_delta bigint, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_tx uuid;
begin
  if not has_permission('wallets.adjust') then raise exception 'forbidden'; end if;
  if p_delta is null or p_delta = 0 then raise exception 'invalid_amount'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then raise exception 'reason_required'; end if;
  perform 1 from wallets where user_id = p_user for update;
  if not found then raise exception 'user_not_found'; end if;
  update wallets set balance = balance + p_delta, updated_at = now() where user_id = p_user and balance + p_delta >= 0;
  if not found then raise exception 'insufficient_funds'; end if;
  insert into transactions (from_user, to_user, amount, kind, note, created_by)
  values (case when p_delta < 0 then p_user end, case when p_delta > 0 then p_user end, abs(p_delta), 'adjustment', left(p_reason, 200), auth.uid())
  returning id into v_tx;
  perform log_audit('wallet_adjust', 'user', p_user::text, jsonb_build_object('delta', p_delta, 'reason', p_reason));
  perform push_notification(p_user, 'balance_adjusted', jsonb_build_object('delta', p_delta));
  return v_tx;
end $$;
grant execute on function public.admin_adjust_balance(uuid, bigint, text) to authenticated;

-- ---------- ranks ----------
create or replace function public.request_rank(p_rank_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_cur smallint; v_new smallint;
begin
  if not is_active_member() then raise exception 'account_restricted'; end if;
  select rd.level into v_cur from profiles p join rank_definitions rd on rd.id = p.rank_id where p.id = auth.uid();
  select level into v_new from rank_definitions where id = p_rank_id;
  if v_new is null or v_new <= v_cur then raise exception 'invalid_rank'; end if;
  insert into rank_requests (user_id, requested_rank_id, reason) values (auth.uid(), p_rank_id, trim(p_reason)) returning id into v_id;
  return v_id;
end $$;
grant execute on function public.request_rank(uuid, text) to authenticated;

create or replace function public._apply_rank(p_user uuid, p_rank uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_old uuid;
begin
  select rank_id into v_old from profiles where id = p_user for update;
  update profiles set rank_id = p_rank where id = p_user;
  insert into rank_history (user_id, from_rank_id, to_rank_id, changed_by, note) values (p_user, v_old, p_rank, auth.uid(), p_note);
end $$;
revoke execute on function public._apply_rank(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.review_rank_request(p_request_id uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r rank_requests%rowtype; v_guild uuid; v_level smallint; v_global boolean;
begin
  select * into r from rank_requests where id = p_request_id for update;
  if not found or r.status <> 'pending' then raise exception 'request_not_pending'; end if;
  select guild_id into v_guild from profiles where id = r.user_id;
  select level into v_level from rank_definitions where id = r.requested_rank_id;
  v_global := has_permission('ranks.approve_requests');
  if not (v_global or (is_guild_admiral(v_guild) and v_level < 8)) then raise exception 'forbidden'; end if;
  if r.user_id = auth.uid() then raise exception 'cannot_review_own_request'; end if;
  if not p_approve and (p_note is null or char_length(trim(p_note)) < 3) then raise exception 'reason_required'; end if;

  update rank_requests set status = case when p_approve then 'approved' else 'rejected' end,
    reviewed_by = auth.uid(), review_note = p_note, reviewed_at = now() where id = r.id;
  if p_approve then perform _apply_rank(r.user_id, r.requested_rank_id, p_note); end if;
  perform log_audit(case when p_approve then 'rank_request_approved' else 'rank_request_rejected' end, 'rank_request', r.id::text, jsonb_build_object('note', p_note));
  perform push_notification(r.user_id, case when p_approve then 'rank_approved' else 'rank_rejected' end, jsonb_build_object('note', p_note));
end $$;
grant execute on function public.review_rank_request(uuid, boolean, text) to authenticated;

create or replace function public.admin_assign_rank(p_user uuid, p_rank uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('ranks.assign') then raise exception 'forbidden'; end if;
  if is_founder(p_user) and not is_founder(auth.uid()) then raise exception 'founder_protected'; end if;
  perform _apply_rank(p_user, p_rank, p_note);
  perform log_audit('rank_assigned', 'user', p_user::text, jsonb_build_object('rank', p_rank, 'note', p_note));
  perform push_notification(p_user, 'rank_approved', jsonb_build_object('note', p_note));
end $$;
grant execute on function public.admin_assign_rank(uuid, uuid, text) to authenticated;

-- ---------- members ----------
create or replace function public.admin_update_member(p_user uuid, p_nickname text, p_guild uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('members.edit') then raise exception 'forbidden'; end if;
  if is_founder(p_user) and not is_founder(auth.uid()) then raise exception 'founder_protected'; end if;
  if p_guild is not null and not exists (select 1 from guilds where id = p_guild and not is_archived) then raise exception 'invalid_guild'; end if;
  update profiles set anime_nickname = coalesce(nullif(trim(p_nickname), ''), anime_nickname), guild_id = coalesce(p_guild, guild_id) where id = p_user;
  perform log_audit('member_updated', 'user', p_user::text, jsonb_build_object('nickname', p_nickname, 'guild', p_guild));
end $$;
grant execute on function public.admin_update_member(uuid, text, uuid) to authenticated;

create or replace function public.ban_member(p_user uuid, p_kind text, p_reason text, p_hours int default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not has_permission('members.ban') then raise exception 'forbidden'; end if;
  if is_founder(p_user) then raise exception 'founder_protected'; end if;
  if role_level_of(p_user) <= role_level_of(auth.uid()) then raise exception 'insufficient_authority'; end if;
  if p_kind not in ('mute','temporary','permanent') then raise exception 'invalid_kind'; end if;
  if p_kind <> 'permanent' and (p_hours is null or p_hours <= 0) then raise exception 'invalid_duration'; end if;
  insert into bans (user_id, kind, reason, issued_by, expires_at)
  values (p_user, p_kind, p_reason, auth.uid(), case when p_kind = 'permanent' then null else now() + make_interval(hours => p_hours) end)
  returning id into v_id;
  if p_kind = 'permanent' then update profiles set status = 'banned' where id = p_user; end if;
  perform log_audit('member_' || p_kind, 'user', p_user::text, jsonb_build_object('reason', p_reason, 'hours', p_hours));
  perform push_notification(p_user, 'sanction_issued', jsonb_build_object('kind', p_kind));
  return v_id;
end $$;
grant execute on function public.ban_member(uuid, text, text, int) to authenticated;

create or replace function public.unban_member(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('members.unban') then raise exception 'forbidden'; end if;
  update bans set lifted_at = now(), lifted_by = auth.uid() where user_id = p_user and lifted_at is null;
  update profiles set status = 'active' where id = p_user and status = 'banned';
  perform log_audit('member_unbanned', 'user', p_user::text, '{}'::jsonb);
end $$;
grant execute on function public.unban_member(uuid) to authenticated;

-- ---------- role management (privilege-escalation safe) ----------
create or replace function public.grant_role(p_user uuid, p_role_key text) returns void
language plpgsql security definer set search_path = public as $$
declare v_role roles%rowtype;
begin
  if not has_permission('settings.manage') then raise exception 'forbidden'; end if;
  select * into v_role from roles where key = p_role_key;
  if not found then raise exception 'role_not_found'; end if;
  if v_role.level = 0 then raise exception 'founder_role_not_grantable'; end if;
  if v_role.level <= role_level_of(auth.uid()) then raise exception 'insufficient_authority'; end if;
  if p_user = auth.uid() then raise exception 'cannot_modify_self'; end if;
  insert into user_roles (user_id, role_id, granted_by) values (p_user, v_role.id, auth.uid()) on conflict do nothing;
  perform log_audit('role_granted', 'user', p_user::text, jsonb_build_object('role', p_role_key));
end $$;
grant execute on function public.grant_role(uuid, text) to authenticated;

create or replace function public.revoke_role(p_user uuid, p_role_key text) returns void
language plpgsql security definer set search_path = public as $$
declare v_role roles%rowtype;
begin
  if not has_permission('settings.manage') then raise exception 'forbidden'; end if;
  select * into v_role from roles where key = p_role_key;
  if not found then raise exception 'role_not_found'; end if;
  if v_role.level = 0 or is_founder(p_user) then raise exception 'founder_protected'; end if;
  if v_role.level <= role_level_of(auth.uid()) then raise exception 'insufficient_authority'; end if;
  delete from user_roles where user_id = p_user and role_id = v_role.id;
  perform log_audit('role_revoked', 'user', p_user::text, jsonb_build_object('role', p_role_key));
end $$;
grant execute on function public.revoke_role(uuid, text) to authenticated;

-- ---------- reports ----------
create or replace function public.submit_report(p_reported uuid, p_category text, p_description text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_active_member() then raise exception 'account_restricted'; end if;
  insert into reports (reporter_id, reported_user_id, category, description) values (auth.uid(), p_reported, p_category, trim(p_description));
end $$;
grant execute on function public.submit_report(uuid, text, text) to authenticated;

create or replace function public.update_report(p_id uuid, p_status text, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('reports.manage') then raise exception 'forbidden'; end if;
  update reports set status = p_status, resolution_notes = p_notes, assigned_to = coalesce(assigned_to, auth.uid()),
    resolved_at = case when p_status in ('accepted','rejected','closed') then now() else null end where id = p_id;
  perform log_audit('report_updated', 'report', p_id::text, jsonb_build_object('status', p_status));
end $$;
grant execute on function public.update_report(uuid, text, text) to authenticated;

-- ---------- statistics (real queries only) ----------
create view public.guild_stats with (security_invoker = true) as
  select g.id as guild_id, count(p.id)::int as member_count
  from guilds g left join profiles p on p.guild_id = g.id and p.status <> 'banned' group by g.id;
grant select on public.guild_stats to authenticated;

create or replace function public.admin_dashboard_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_permission('members.view') then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'total_members', (select count(*) from profiles),
    'active_members', (select count(*) from profiles where status = 'active'),
    'new_reports', (select count(*) from reports where status = 'new'),
    'pending_rank_requests', (select count(*) from rank_requests where status = 'pending'),
    'transactions_7d', (select count(*) from transactions where created_at > now() - interval '7 days'),
    'active_sanctions', (select count(*) from bans where lifted_at is null and (expires_at is null or expires_at > now()))
  );
end $$;
grant execute on function public.admin_dashboard_stats() to authenticated;

-- ---------- help center search (Arabic-aware) ----------
create or replace function public.normalize_text(t text) returns text
language sql immutable as $$
  select lower(regexp_replace(translate(
    regexp_replace(coalesce(t, ''), '[\u064B-\u065F\u0670\u0640]', '', 'g'),
    'إأآٱىةؤئ', 'اااا'||'ي'||'ه'||'و'||'ي'), '\s+', ' ', 'g'));
$$;

create or replace function public.search_help(p_query text, p_lang text default 'ar', p_limit int default 10, p_offset int default 0)
returns table (id uuid, category_id uuid, question text, answer text, score int)
language sql stable security definer set search_path = public as $$
  with q as (
    select w.term from unnest(string_to_array(normalize_text(trim(p_query)), ' ')) as w(term) where char_length(w.term) >= 2
  ), docs as (
    select a.id, a.category_id,
      case when p_lang = 'en' then a.question_en else a.question_ar end as question,
      case when p_lang = 'en' then a.answer_en else a.answer_ar end as answer,
      normalize_text(a.question_ar || ' ' || a.question_en) as qtext,
      normalize_text(a.keywords) as ktext,
      normalize_text(a.answer_ar || ' ' || a.answer_en) as atext
    from help_articles a join help_categories c on c.id = a.category_id
    where a.is_published and c.is_published
  )
  select d.id, d.category_id, d.question, d.answer,
    sum((case when d.qtext like '%' || q.term || '%' then 5 else 0 end)
      + (case when d.ktext like '%' || q.term || '%' then 4 else 0 end)
      + (case when d.atext like '%' || q.term || '%' then 1 else 0 end))::int as score
  from docs d cross join q
  group by d.id, d.category_id, d.question, d.answer
  having sum((case when d.qtext like '%' || q.term || '%' then 5 else 0 end)
      + (case when d.ktext like '%' || q.term || '%' then 4 else 0 end)
      + (case when d.atext like '%' || q.term || '%' then 1 else 0 end)) > 0
  order by score desc, d.question
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
$$;
grant execute on function public.search_help(text, text, int, int) to anon, authenticated;
