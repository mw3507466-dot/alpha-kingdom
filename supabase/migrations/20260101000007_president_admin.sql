-- President + branch admins: warnings, kick requests, salaries and titles.
-- Safe to run on a database that already has migrations 0001-0006.

-- Member title + salary live on the profile.
alter table public.profiles add column if not exists title text not null default '' check (char_length(title) <= 60);
alter table public.profiles add column if not exists salary bigint not null default 0 check (salary >= 0);
alter table public.profiles add column if not exists last_salary_at timestamptz;

-- Salary payments are their own transaction kind.
alter table public.transactions drop constraint if exists transactions_kind_check;
alter table public.transactions add constraint transactions_kind_check
  check (kind in ('transfer','reward','adjustment','salary'));

create table public.warnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  issued_by uuid not null references public.profiles(id),
  reason text not null check (char_length(reason) between 3 and 500),
  created_at timestamptz not null default now()
);
create index if not exists warnings_user_idx on public.warnings (user_id, created_at desc);

create table public.kick_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  requested_by uuid not null references public.profiles(id),
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references public.profiles(id),
  review_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create unique index if not exists kick_requests_one_pending_uq on public.kick_requests (user_id) where status = 'pending';

-- A branch can have several admins now (was: exactly one active admiral).
drop index if exists public.guild_leaders_one_active_uq;
create unique index if not exists guild_leaders_one_row_uq
  on public.guild_leaders (guild_id, user_id) where is_active;

-- New permissions and the president / admin roles.
insert into public.permissions (key) values
  ('members.warn'),('members.kick_request'),('members.kick'),('salaries.manage'),('titles.manage')
on conflict (key) do nothing;

insert into public.roles (key, name_en, name_ar, level, is_system) values
  ('president','President','الرئيس',0,true),
  ('admin','Admin','أدمن',4,true)
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, p.key from public.roles r cross join public.permissions p
where r.key in ('president','founder')
   or (r.key = 'admin' and p.key in ('members.view','members.edit','members.ban','members.warn',
      'members.kick_request','ranks.approve_requests','reports.view','reports.manage',
      'announcements.publish','guilds.manage_members','audit.view'))
on conflict do nothing;

-- ---------- helpers ----------
create or replace function public.is_president(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles ur join roles r on r.id = ur.role_id
    where ur.user_id = p_user and r.key in ('president','founder'));
$$;

create or replace function public.is_admin_user(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_president(p_user) or exists (
    select 1 from user_roles ur join roles r on r.id = ur.role_id
    where ur.user_id = p_user and r.key = 'admin')
  or exists (select 1 from guild_leaders where user_id = p_user and is_active);
$$;

-- ---------- president claim ----------
-- Registering or logging in with the president password grants the role.
-- Only the SHA-256 fingerprint is stored; several presidents can exist.
create or replace function public.claim_president(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_role uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if encode(sha256(coalesce(p_code, '')::bytea), 'hex')
       <> 'c2e735b96c517d18ec06edb8b1a1c0cacdc16c1ba147d62f210654600fa07187' then
    raise exception 'president_code_invalid';
  end if;
  select id into v_role from roles where key = 'president';
  insert into user_roles (user_id, role_id, granted_by) values (auth.uid(), v_role, auth.uid())
  on conflict do nothing;
  perform log_audit('president_claimed', 'user', auth.uid()::text, '{}'::jsonb);
  return true;
end $$;

-- Presidents may hand out the admin role (grant_role already checks authority,
-- but it requires settings.manage; presidents hold every permission).
-- ---------- warnings and kick requests ----------
create or replace function public.warn_member(p_user uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not (has_permission('members.warn') or is_admin_user(auth.uid())) then raise exception 'forbidden'; end if;
  if is_president(p_user) then raise exception 'founder_protected'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then raise exception 'reason_required'; end if;
  insert into warnings (user_id, issued_by, reason) values (p_user, auth.uid(), trim(p_reason))
  returning id into v_id;
  perform log_audit('member_warned', 'user', p_user::text, jsonb_build_object('reason', p_reason));
  perform push_notification(p_user, 'warning_issued', jsonb_build_object('reason', p_reason));
  return v_id;
end $$;

create or replace function public.request_kick(p_user uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_president uuid;
begin
  if not (has_permission('members.kick_request') or is_admin_user(auth.uid())) then raise exception 'forbidden'; end if;
  if is_president(p_user) then raise exception 'founder_protected'; end if;
  if p_user = auth.uid() then raise exception 'cannot_modify_self'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then raise exception 'reason_required'; end if;
  begin
    insert into kick_requests (user_id, requested_by, reason) values (p_user, auth.uid(), trim(p_reason))
    returning id into v_id;
  exception when unique_violation then raise exception 'kick_request_pending';
  end;
  perform log_audit('kick_requested', 'user', p_user::text, jsonb_build_object('reason', p_reason));
  for v_president in
    select ur.user_id from user_roles ur join roles r on r.id = ur.role_id
    where r.key in ('president','founder')
  loop
    perform push_notification(v_president, 'kick_requested', jsonb_build_object('reason', p_reason));
  end loop;
  return v_id;
end $$;

create or replace function public.review_kick_request(p_id uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r kick_requests%rowtype;
begin
  if not is_president(auth.uid()) then raise exception 'forbidden'; end if;
  select * into r from kick_requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'request_not_pending'; end if;
  update kick_requests set status = case when p_approve then 'approved' else 'rejected' end,
    reviewed_by = auth.uid(), review_note = p_note, reviewed_at = now() where id = r.id;
  if p_approve then
    insert into bans (user_id, kind, reason, issued_by)
    values (r.user_id, 'permanent', r.reason, auth.uid());
    update profiles set status = 'banned' where id = r.user_id;
  end if;
  perform log_audit(case when p_approve then 'kick_approved' else 'kick_rejected' end,
    'kick_request', r.id::text, jsonb_build_object('note', p_note));
  perform push_notification(r.user_id, case when p_approve then 'kick_approved' else 'kick_rejected' end,
    jsonb_build_object('note', p_note));
  perform push_notification(r.requested_by, case when p_approve then 'kick_approved' else 'kick_rejected' end,
    jsonb_build_object('note', p_note));
end $$;

-- Permanent kicks are president-only; admins keep mute / temporary bans.
create or replace function public.ban_member(p_user uuid, p_kind text, p_reason text, p_hours int default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not (has_permission('members.ban') or is_admin_user(auth.uid())) then raise exception 'forbidden'; end if;
  if is_president(p_user) then raise exception 'founder_protected'; end if;
  if p_kind = 'permanent' and not is_president(auth.uid()) then raise exception 'forbidden'; end if;
  if role_level_of(p_user) <= role_level_of(auth.uid()) and not is_president(auth.uid()) then
    raise exception 'insufficient_authority';
  end if;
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

-- ---------- titles and salaries ----------
create or replace function public.set_member_title(p_user uuid, p_title text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (has_permission('titles.manage') or is_president(auth.uid())) then raise exception 'forbidden'; end if;
  update profiles set title = left(trim(coalesce(p_title, '')), 60) where id = p_user;
  if not found then raise exception 'user_not_found'; end if;
  perform log_audit('title_set', 'user', p_user::text, jsonb_build_object('title', p_title));
  perform push_notification(p_user, 'title_granted', jsonb_build_object('title', p_title));
end $$;

create or replace function public.set_member_salary(p_user uuid, p_amount bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (has_permission('salaries.manage') or is_president(auth.uid())) then raise exception 'forbidden'; end if;
  if p_amount is null or p_amount < 0 then raise exception 'invalid_amount'; end if;
  update profiles set salary = p_amount where id = p_user;
  if not found then raise exception 'user_not_found'; end if;
  perform log_audit('salary_set', 'user', p_user::text, jsonb_build_object('amount', p_amount));
end $$;

create or replace function public._pay_salary(p_user uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_amount bigint;
begin
  select salary into v_amount from profiles
  where id = p_user and status = 'active' and salary > 0
    and (last_salary_at is null or last_salary_at < now() - interval '7 days')
  for update;
  if v_amount is null then return false; end if;
  update wallets set balance = balance + v_amount, updated_at = now() where user_id = p_user;
  insert into transactions (to_user, amount, kind, note, created_by)
  values (p_user, v_amount, 'salary', 'weekly salary', auth.uid());
  update profiles set last_salary_at = now() where id = p_user;
  perform push_notification(p_user, 'salary_paid', jsonb_build_object('amount', v_amount));
  return true;
end $$;
revoke execute on function public._pay_salary(uuid) from public, anon, authenticated;

create or replace function public.pay_salary(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (has_permission('salaries.manage') or is_president(auth.uid())) then raise exception 'forbidden'; end if;
  if not exists (select 1 from profiles where id = p_user and salary > 0) then raise exception 'no_salary'; end if;
  if not _pay_salary(p_user) then raise exception 'salary_not_due'; end if;
  perform log_audit('salary_paid', 'user', p_user::text, '{}'::jsonb);
end $$;

create or replace function public.pay_salaries() returns int
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_count int := 0;
begin
  if not (has_permission('salaries.manage') or is_president(auth.uid())) then raise exception 'forbidden'; end if;
  for v_user in select id from profiles where status = 'active' and salary > 0 loop
    if _pay_salary(v_user) then v_count := v_count + 1; end if;
  end loop;
  perform log_audit('salaries_paid', 'kingdom', null, jsonb_build_object('count', v_count));
  return v_count;
end $$;

-- ---------- branch admins (several per branch) ----------
create or replace function public.assign_guild_leader(p_guild uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (has_permission('guilds.manage_members') or is_president(auth.uid())) then raise exception 'forbidden'; end if;
  if not exists (select 1 from guilds where id = p_guild and not is_archived) then raise exception 'invalid_guild'; end if;
  if not exists (select 1 from profiles where id = p_user and guild_id = p_guild and status = 'active') then
    raise exception 'member_not_in_guild';
  end if;
  insert into guild_leaders (guild_id, user_id) values (p_guild, p_user)
  on conflict (guild_id, user_id) where is_active do nothing;
  perform log_audit('guild_admin_assigned', 'guild', p_guild::text, jsonb_build_object('user', p_user));
  perform push_notification(p_user, 'role_granted', '{}'::jsonb);
end $$;

create or replace function public.remove_guild_admin(p_guild uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (has_permission('guilds.manage_members') or is_president(auth.uid())) then raise exception 'forbidden'; end if;
  update guild_leaders set is_active = false, ended_at = now()
  where guild_id = p_guild and user_id = p_user and is_active;
  perform log_audit('guild_admin_removed', 'guild', p_guild::text, jsonb_build_object('user', p_user));
end $$;

-- News: presidents and admins can publish (announcements RLS checks the
-- permission, so make sure the admin role carries it even on older databases).
insert into public.role_permissions (role_id, permission_key)
select r.id, 'announcements.publish' from public.roles r where r.key in ('president','admin')
on conflict do nothing;

-- ---------- row level security for the new tables ----------
alter table public.warnings enable row level security;
alter table public.kick_requests enable row level security;
revoke insert, update, delete on public.warnings, public.kick_requests from anon, authenticated;
grant select on public.warnings, public.kick_requests to authenticated;
drop policy if exists warnings_read on public.warnings;
create policy warnings_read on public.warnings for select to authenticated
  using (user_id = auth.uid() or has_permission('members.view') or is_admin_user(auth.uid()));
drop policy if exists kick_requests_read on public.kick_requests;
create policy kick_requests_read on public.kick_requests for select to authenticated
  using (requested_by = auth.uid() or is_president(auth.uid()) or has_permission('members.view'));

grant execute on function
  public.claim_president(text),
  public.warn_member(uuid, text),
  public.request_kick(uuid, text),
  public.review_kick_request(uuid, boolean, text),
  public.set_member_title(uuid, text),
  public.set_member_salary(uuid, bigint),
  public.pay_salary(uuid),
  public.pay_salaries(),
  public.remove_guild_admin(uuid, uuid),
  public.is_president(uuid),
  public.is_admin_user(uuid)
to authenticated;
