-- توفيق جدول طلبات المتجر الفعلي مع الكود الجديد.
-- الجدول الموجود في القاعدة شكله قديم: item_id وdecided_at وdecided_by،
-- ومفيهوش item_key ولا price ولا detail، ودالتا الطلب والتنفيذ مش موجودين.
-- التعديل ده بيضيف الناقص وينقل البيانات القديمة من غير ما يمسح حاجة،
-- وبيعمل الدوال والسجل ولوحة السيطرة على الشكل اللي الكود بيندهه.

alter table public.shop_requests add column if not exists item_key text;
alter table public.shop_requests add column if not exists price bigint;
alter table public.shop_requests add column if not exists detail text;
alter table public.shop_requests add column if not exists handled_by uuid;
alter table public.shop_requests add column if not exists handled_at timestamptz;

-- نقل القيم من الأعمدة القديمة لو موجودة.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'shop_requests'
               and column_name = 'item_id') then
    execute 'update public.shop_requests set item_key = coalesce(item_key, item_id)
             where item_key is null';
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'shop_requests'
               and column_name = 'decided_by') then
    execute 'update public.shop_requests set handled_by = coalesce(handled_by, decided_by)
             where handled_by is null';
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'shop_requests'
               and column_name = 'decided_at') then
    execute 'update public.shop_requests set handled_at = coalesce(handled_at, decided_at)
             where handled_at is null';
  end if;
end $$;

-- الأعمدة القديمة ما توقفش إدخال طلب جديد لو كانت إجبارية.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'shop_requests'
               and column_name = 'item_id') then
    execute 'alter table public.shop_requests alter column item_id drop not null';
  end if;
end $$;

-- سعر الطلبات القديمة من جدول الخدمات لو متاح، والباقي صفر بدل الفراغ.
do $$
begin
  if to_regclass('public.shop_services') is not null then
    execute 'update public.shop_requests sr set price = ss.price
             from public.shop_services ss
             where sr.price is null and ss.key = sr.item_key';
  end if;
end $$;

update public.shop_requests
set item_key = coalesce(item_key, ''), price = coalesce(price, 0);

-- حالات قديمة بأسماء مختلفة تتحول لأسماء الكود: pending وdone وrejected.
update public.shop_requests set status = 'done'
where status in ('approved', 'completed', 'executed');
update public.shop_requests set status = 'rejected'
where status in ('denied', 'refused');
update public.shop_requests set status = 'pending'
where status in ('new', 'waiting', 'under_review');

alter table public.shop_requests alter column item_key set not null;
alter table public.shop_requests alter column price set default 0;
alter table public.shop_requests alter column price set not null;

-- طلب واحد مستني لكل خدمة. لو فيه تكرار قديم، التعديل ما يقعش كله.
do $$
begin
  create unique index if not exists shop_requests_one_pending
    on public.shop_requests (user_id, item_key) where status = 'pending';
exception when others then
  raise notice 'shop_requests_one_pending skipped: %', sqlerrm;
end $$;

alter table public.shop_requests enable row level security;

-- اللي ينفذوا الطلبات: المؤسس ونائب المؤسس والإمبراطور ونائب الإمبراطور
-- والمحميين الاتنين.
create or replace function public.can_manage_shop_requests() returns boolean
language sql stable security definer set search_path = public as $$
  select is_protected_admin(auth.uid()) or exists (
    select 1 from user_roles ur join roles r on r.id = ur.role_id
    where ur.user_id = auth.uid()
      and r.key in ('kingdom_founder', 'vice_kingdom_founder', 'founder',
                    'vice_founder', 'emperor', 'vice_emperor', 'president')
  );
$$;
revoke execute on function public.can_manage_shop_requests() from public, anon;
grant execute on function public.can_manage_shop_requests() to authenticated;

-- العضو يشوف طلباته، والإدارة تشوف الكل. الكتابة من الدوال بس.
revoke all on public.shop_requests from anon, authenticated;
grant select on public.shop_requests to authenticated;
drop policy if exists shop_requests_read on public.shop_requests;
create policy shop_requests_read on public.shop_requests
  for select to authenticated
  using (user_id = auth.uid() or can_manage_shop_requests());

-- طلب خدمة: خصم مرة واحدة وطلب مستني عند الإدارة.
create or replace function public.request_shop_service(p_key text, p_detail text default '')
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_price bigint; v_balance bigint; v_detail text;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_key not in ('title_change', 'guild_visit', 'high_rank_meeting') then
    raise exception 'invalid_amount';
  end if;
  if exists (select 1 from shop_requests
             where user_id = v_uid and item_key = p_key and status = 'pending') then
    raise exception 'already_requested';
  end if;
  select price into v_price from shop_services where key = p_key;
  if v_price is null then raise exception 'invalid_amount'; end if;
  v_detail := nullif(left(trim(coalesce(p_detail, '')), 200), '');
  update wallets set balance = balance - v_price, updated_at = now()
    where user_id = v_uid and balance >= v_price returning balance into v_balance;
  if v_balance is null then raise exception 'insufficient_funds'; end if;
  insert into shop_requests (user_id, item_key, price, detail)
  values (v_uid, p_key, v_price, v_detail);
  insert into shop_purchases (user_id, item_key, price) values (v_uid, p_key, v_price);
  -- سجل الحركة والإشعارات ما يوقعوش الطلب نفسه لو شكلهم مختلف.
  begin
    insert into transactions (from_user, amount, kind, note, created_by)
    values (v_uid, v_price, 'adjustment', 'shop_request:' || p_key, v_uid);
  exception when others then null;
  end;
  begin
    insert into notifications (user_id, type, params)
    select distinct ur.user_id, 'shop_request',
           jsonb_build_object('item', p_key, 'from', v_uid)
    from user_roles ur join roles r on r.id = ur.role_id
    where (r.key in ('kingdom_founder', 'vice_kingdom_founder', 'founder',
                    'vice_founder', 'emperor', 'vice_emperor', 'president')
           or is_protected_admin(ur.user_id))
      and ur.user_id <> v_uid;
    insert into notifications (user_id, type, params)
    select p.id, 'shop_request', jsonb_build_object('item', p_key, 'from', v_uid)
    from profiles p
    where is_protected_admin(p.id) and p.id <> v_uid
      and not exists (select 1 from notifications n
                      where n.user_id = p.id and n.type = 'shop_request'
                        and n.params->>'from' = v_uid::text
                        and n.params->>'item' = p_key
                        and n.created_at > now() - interval '1 minute');
  exception when others then null;
  end;
  return v_balance;
end $$;
revoke execute on function public.request_shop_service(text, text) from public, anon;
grant execute on function public.request_shop_service(text, text) to authenticated;

-- تنفيذ الطلب أو رفضه، والرفض بيرجع النقاط لصاحبه.
create or replace function public.handle_shop_request(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare v_req public.shop_requests%rowtype;
begin
  if not can_manage_shop_requests() or not is_active_member() then
    raise exception 'forbidden';
  end if;
  if p_status not in ('done', 'rejected') then raise exception 'invalid_amount'; end if;
  select * into v_req from shop_requests where id = p_id for update;
  if v_req.id is null then raise exception 'not_found'; end if;
  if v_req.status <> 'pending' then raise exception 'already_handled'; end if;
  update shop_requests
    set status = p_status, handled_by = auth.uid(), handled_at = now()
    where id = p_id;
  if p_status = 'rejected' then
    update wallets set balance = balance + v_req.price, updated_at = now()
      where user_id = v_req.user_id;
    begin
      insert into transactions (to_user, amount, kind, note, created_by)
      values (v_req.user_id, v_req.price, 'adjustment',
              'shop_refund:' || v_req.item_key, auth.uid());
    exception when others then null;
    end;
  end if;
  begin
    perform push_notification(v_req.user_id, 'shop_request_' || p_status,
      jsonb_build_object('item', v_req.item_key));
  exception when others then null;
  end;
end $$;
revoke execute on function public.handle_shop_request(uuid, text) from public, anon;
grant execute on function public.handle_shop_request(uuid, text) to authenticated;

-- سجل طلبات المتجر على الأعمدة الجديدة، والتريجر القديم يتشال.
create or replace function public.log_shop_request() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_audit('shop_request_created', 'shop_request', new.id::text,
      jsonb_build_object('item', new.item_key, 'price', new.price));
  elsif new.status is distinct from old.status then
    perform public.log_audit('shop_request_' || new.status, 'shop_request', new.id::text,
      jsonb_build_object('item', new.item_key, 'price', new.price,
                         'owner', new.user_id));
  end if;
  return new;
end $$;
drop trigger if exists audit_shop_request on public.shop_requests;
drop trigger if exists log_shop_request on public.shop_requests;
create trigger log_shop_request
after insert or update on public.shop_requests
for each row execute function public.log_shop_request();

-- لوحة السيطرة للمحميين بس، على أعمدة الطلبات الجديدة.
create or replace function public.control_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_result jsonb;
begin
  if not public.is_protected_admin(auth.uid()) then
    raise exception 'forbidden';
  end if;
  select jsonb_build_object(
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'username', p.username, 'nickname', p.anime_nickname,
        'status', p.status, 'balance', coalesce(w.balance, 0),
        'guild', g.name, 'rank', rd.name_ar,
        'protected', public.is_protected_admin(p.id),
        'joined_at', p.joined_at) order by p.joined_at)
      from profiles p
      left join wallets w on w.user_id = p.id
      left join guilds g on g.id = p.guild_id
      left join rank_definitions rd on rd.id = p.rank_id), '[]'::jsonb),
    'shop_requests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sr.id, 'item_key', sr.item_key, 'price', sr.price,
        'detail', sr.detail, 'created_at', sr.created_at,
        'username', p.username) order by sr.created_at)
      from shop_requests sr join profiles p on p.id = sr.user_id
      where sr.status = 'pending'), '[]'::jsonb),
    'reports', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'category', r.category, 'description', r.description,
        'status', r.status, 'created_at', r.created_at,
        'reporter', rp.username, 'reported', dp.username)
        order by r.created_at desc)
      from reports r
      left join profiles rp on rp.id = r.reporter_id
      left join profiles dp on dp.id = r.reported_user_id
      where r.status in ('new', 'under_review')), '[]'::jsonb),
    'audit', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'action', a.action, 'target_type', a.target_type,
        'target_id', a.target_id, 'details', a.details,
        'created_at', a.created_at, 'actor', ap.username)
        order by a.created_at desc)
      from (select * from administration_audit_logs
            order by created_at desc limit 100) a
      left join profiles ap on ap.id = a.actor_id), '[]'::jsonb)
  ) into v_result;
  return v_result;
end $$;
revoke execute on function public.control_overview() from public, anon;
grant execute on function public.control_overview() to authenticated;

-- الشراء المباشر للخدمات التلاتة يتقفل، عشان ما يحصلش خصم من غير طلب.
do $$
declare v_def text;
begin
  if to_regprocedure('public.buy_shop_item(text,bigint,text)') is not null then
    v_def := pg_get_functiondef('public.buy_shop_item(text,bigint,text)'::regprocedure);
    if position('use_shop_request' in v_def) = 0 then
      v_def := replace(v_def,
        'select price into v_price from shop_services where key = p_key;',
        'if p_key in (''title_change'', ''guild_visit'', ''high_rank_meeting'') then raise exception ''use_shop_request''; end if;'
        || chr(10) || '  select price into v_price from shop_services where key = p_key;');
      if position('use_shop_request' in v_def) = 0 then
        raise notice 'buy_shop_item not patched';
      else
        execute v_def;
      end if;
    end if;
  end if;
end $$;
