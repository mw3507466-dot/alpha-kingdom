-- خدمات المتجر بقت طلبات تنفيذ عند الإدارة، مش خصم على الفاضي.
-- تغيير اللقب وزيارة القسم ومقابلة رتبة عليا: العضو يطلب،
-- والمؤسس ونائب المؤسس والإمبراطور ونائب الإمبراطور والمحميين الاتنين ينفذوا أو يرفضوا.
-- الرفض بيرجع النقاط. مراجعة البلاغ تفضل فورية زي ما هي.

create table if not exists public.shop_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_key text not null check (item_key in ('title_change', 'guild_visit', 'high_rank_meeting')),
  price bigint not null check (price > 0),
  detail text check (detail is null or char_length(detail) <= 200),
  status text not null default 'pending' check (status in ('pending', 'done', 'rejected')),
  handled_by uuid references public.profiles(id),
  handled_at timestamptz,
  created_at timestamptz not null default now()
);

-- طلب واحد مستني لكل خدمة، فالدوسة المزدوجة ما تعملش طلبين ولا خصمين.
create unique index if not exists shop_requests_one_pending
  on public.shop_requests (user_id, item_key) where status = 'pending';

alter table public.shop_requests enable row level security;

-- اللي ينفذوا الطلبات: المؤسس ونائب المؤسس والإمبراطور ونائب الإمبراطور والمحميين الاتنين.
-- president هو الاسم القديم للمقعد الأعلى وبيشتغل بمستواه.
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
  insert into transactions (from_user, amount, kind, note, created_by)
  values (v_uid, v_price, 'adjustment', 'shop_request:' || p_key, v_uid);
  -- إشعار لكل اللي يقدروا ينفذوا الطلب.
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
    insert into transactions (to_user, amount, kind, note, created_by)
    values (v_req.user_id, v_req.price, 'adjustment',
            'shop_refund:' || v_req.item_key, auth.uid());
  end if;
  perform push_notification(v_req.user_id, 'shop_request_' || p_status,
    jsonb_build_object('item', v_req.item_key));
end $$;
revoke execute on function public.handle_shop_request(uuid, text) from public, anon;
grant execute on function public.handle_shop_request(uuid, text) to authenticated;

-- الشراء المباشر للخدمات التلاتة يتقفل، عشان ما يحصلش خصم من غير طلب.
do $$
declare v_def text := pg_get_functiondef('public.buy_shop_item(text,bigint,text)'::regprocedure);
begin
  if position('use_shop_request' in v_def) = 0 then
    v_def := replace(v_def,
      'select price into v_price from shop_services where key = p_key;',
      'if p_key in (''title_change'', ''guild_visit'', ''high_rank_meeting'') then raise exception ''use_shop_request''; end if;'
      || chr(10) || '  select price into v_price from shop_services where key = p_key;');
    if position('use_shop_request' in v_def) = 0 then
      raise exception 'buy_shop_item not patched';
    end if;
    execute v_def;
  end if;
end $$;
