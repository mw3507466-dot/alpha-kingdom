-- One hierarchy everywhere: Founder, Vice Founder, Emperor, Vice Emperor,
-- Guild Admiral. "president" stays as the old name for the top seat.

insert into public.roles (key, name_en, name_ar, level, is_system) values
  ('founder','Founder','المؤسس',0,true),
  ('vice_founder','Vice Founder','نائب المؤسس',1,true),
  ('emperor','Emperor','الإمبراطور',2,true),
  ('vice_emperor','Vice Emperor','نائب الإمبراطور',3,true),
  ('admiral','Guild Admiral','أمير القسم',4,true),
  ('president','President','الرئيس',0,true),
  ('admin','Admin','أدمن',5,true)
on conflict (key) do update set name_en = excluded.name_en, name_ar = excluded.name_ar,
  level = excluded.level;

-- every seat gets its permissions by rank, not only president/admin
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key from public.roles r cross join public.permissions p
where r.key in ('founder','president','vice_founder')
   or (r.key = 'emperor' and p.key not in ('settings.manage','members.kick'))
   or (r.key = 'vice_emperor' and p.key in (
      'members.view','members.edit','members.ban','members.unban','members.warn',
      'members.kick_request','ranks.assign','ranks.approve_requests','reports.view',
      'reports.manage','announcements.publish','guilds.manage_members','audit.view',
      'tasks.manage','events.manage','achievements.grant','titles.manage','salaries.manage',
      'wallets.view','wallets.adjust','transactions.review','guilds.create','guilds.edit',
      'help.manage'))
   or (r.key in ('admiral','admin') and p.key in (
      'members.view','members.warn','members.kick_request','ranks.approve_requests',
      'reports.view','announcements.publish','guilds.manage_members','audit.view'))
on conflict do nothing;

-- top four seats hold the president tools; president = founder-level alias
create or replace function public.is_president(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles ur join roles r on r.id = ur.role_id
    where ur.user_id = p_user and r.level <= 3);
$$;

create or replace function public.is_admin_user(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles ur join roles r on r.id = ur.role_id
    where ur.user_id = p_user and r.level <= 5)
  or exists (select 1 from guild_leaders where user_id = p_user and is_active);
$$;

-- kick requests notify the whole top leadership, not only president/founder
create or replace function public.request_kick(p_user uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_leader uuid;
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
  for v_leader in
    select distinct ur.user_id from user_roles ur join roles r on r.id = ur.role_id where r.level <= 3
  loop
    perform push_notification(v_leader, 'kick_requested', jsonb_build_object('reason', p_reason));
  end loop;
  return v_id;
end $$;

-- president claim stays, with a simple attempt limit per account
create or replace function public.claim_president(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_role uuid; v_tries int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select count(*) into v_tries from administration_audit_logs
    where actor_id = auth.uid() and action = 'president_claim_failed'
      and created_at > now() - interval '1 hour';
  if v_tries >= 10 then raise exception 'forbidden'; end if;
  if encode(sha256(coalesce(p_code, '')::bytea), 'hex')
       <> 'c2e735b96c517d18ec06edb8b1a1c0cacdc16c1ba147d62f210654600fa07187' then
    perform log_audit('president_claim_failed', 'user', auth.uid()::text, '{}'::jsonb);
    raise exception 'president_code_invalid';
  end if;
  select id into v_role from roles where key = 'president';
  insert into user_roles (user_id, role_id, granted_by) values (auth.uid(), v_role, auth.uid())
  on conflict do nothing;
  perform log_audit('president_claimed', 'user', auth.uid()::text, '{}'::jsonb);
  return true;
end $$;

-- WhatsApp join links per branch (the site shows links, it cannot run groups)
alter table public.guilds add column if not exists whatsapp_url text
  check (whatsapp_url is null or whatsapp_url ~ '^https://(chat\.whatsapp\.com|wa\.me)/');

-- ---------- rewards: tasks, achievements, shop ----------
create table if not exists public.reward_claims (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('task','achievement')),
  claim_key text not null,
  amount bigint not null check (amount between 1 and 1000),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, claim_key)
);
create table if not exists public.shop_purchases (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_key text not null,
  price bigint not null check (price between 1 and 100000),
  created_at timestamptz not null default now(),
  primary key (user_id, item_key)
);
alter table public.reward_claims enable row level security;
alter table public.shop_purchases enable row level security;
grant select on public.reward_claims, public.shop_purchases to authenticated;
drop policy if exists reward_claims_read on public.reward_claims;
create policy reward_claims_read on public.reward_claims for select to authenticated
  using (user_id = auth.uid() or has_permission('members.view'));
drop policy if exists shop_purchases_read on public.shop_purchases;
create policy shop_purchases_read on public.shop_purchases for select to authenticated
  using (user_id = auth.uid() or has_permission('members.view'));

create or replace function public.claim_reward(p_kind text, p_key text, p_amount bigint, p_title text default '')
returns bigint language plpgsql security definer set search_path = public as $$
declare v_balance bigint;
begin
  if auth.uid() is null then raise exception 'forbidden'; end if;
  if p_kind not in ('task','achievement') or p_amount < 1 or p_amount > 1000 then
    raise exception 'invalid_amount';
  end if;
  insert into reward_claims (user_id, kind, claim_key, amount)
  values (auth.uid(), p_kind, left(p_key, 80), p_amount)
  on conflict do nothing;
  if not found then raise exception 'already_claimed'; end if;
  update wallets set balance = balance + p_amount, updated_at = now()
    where user_id = auth.uid() returning balance into v_balance;
  insert into transactions (to_user, amount, kind, note, created_by)
  values (auth.uid(), p_amount, 'reward', p_kind || ':' || left(p_key, 60), auth.uid());
  if coalesce(trim(p_title), '') <> '' then
    update profiles set title = left(trim(p_title), 60) where id = auth.uid();
  end if;
  return coalesce(v_balance, 0);
end $$;
grant execute on function public.claim_reward(text, text, bigint, text) to authenticated;

create or replace function public.buy_shop_item(p_key text, p_price bigint, p_title text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_balance bigint;
begin
  if auth.uid() is null then raise exception 'forbidden'; end if;
  if p_price < 1 or p_price > 100000 then raise exception 'invalid_amount'; end if;
  insert into shop_purchases (user_id, item_key, price)
  values (auth.uid(), left(p_key, 60), p_price) on conflict do nothing;
  if not found then raise exception 'already_owned'; end if;
  update wallets set balance = balance - p_price, updated_at = now()
    where user_id = auth.uid() and balance >= p_price returning balance into v_balance;
  if v_balance is null then raise exception 'insufficient_funds'; end if;
  insert into transactions (from_user, amount, kind, note, created_by)
  values (auth.uid(), p_price, 'adjustment', 'shop:' || left(p_key, 60), auth.uid());
  if coalesce(trim(p_title), '') <> '' then
    update profiles set title = left(trim(p_title), 60) where id = auth.uid();
  end if;
  return v_balance;
end $$;
grant execute on function public.buy_shop_item(text, bigint, text) to authenticated;
