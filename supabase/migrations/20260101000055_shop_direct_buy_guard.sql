-- قفل الشراء المباشر لخدمات الطلبات، وتصليح فهرس الطلب المستني.
-- تغيير اللقب وزيارة القسم ومقابلة رتبة عليا لازم يعدوا على طلب تنفيذ،
-- ومراجعة البلاغ تفضل شراء مباشر زي ما هي.

-- الحارس بيتحط في دالة الشراء نفسها، قبل خصم أي نقاط.
-- شكل الدالة الفعلي في القاعدة مكتوب key=p_key من غير مسافات،
-- فالترقيع بيقبل المسافات أو عدمها، ولو ما لقاش مكانه بيوقف بصوت عالي.
do $$
declare v_def text; v_new text;
begin
  if to_regprocedure('public.buy_shop_item(text,bigint,text)') is null then
    raise exception 'buy_shop_item_missing';
  end if;
  v_def := pg_get_functiondef('public.buy_shop_item(text,bigint,text)'::regprocedure);
  if position('use_shop_request' in v_def) = 0 then
    v_new := regexp_replace(v_def,
      '(select\s+price\s+into\s+v_price\s+from\s+shop_services\s+where\s+key\s*=\s*p_key\s*;)',
      'if p_key in (''title_change'', ''guild_visit'', ''high_rank_meeting'') then raise exception ''use_shop_request''; end if;'
      || chr(10) || '  \1', 'i');
    if position('use_shop_request' in v_new) = 0 then
      v_new := regexp_replace(v_def, '\mbegin\M',
        'begin' || chr(10)
        || '  if p_key in (''title_change'', ''guild_visit'', ''high_rank_meeting'') then raise exception ''use_shop_request''; end if;',
        'i');
    end if;
    if position('use_shop_request' in v_new) = 0 then
      raise exception 'buy_shop_item_not_patched';
    end if;
    execute v_new;
  end if;
end $$;

revoke execute on function public.buy_shop_item(text, bigint, text) from public, anon;
grant execute on function public.buy_shop_item(text, bigint, text) to authenticated;

-- الفهرس القديم كان على item_id، والطلبات الجديدة بتتكتب في item_key.
drop index if exists public.shop_requests_one_pending;
create unique index shop_requests_one_pending
  on public.shop_requests (user_id, item_key)
  where status = 'pending';

-- تأكيد أخير: الحارس موجود، والفهرس على العمود الجديد.
do $$
begin
  if position('use_shop_request' in
      pg_get_functiondef('public.buy_shop_item(text,bigint,text)'::regprocedure)) = 0 then
    raise exception 'buy_shop_item_guard_missing';
  end if;
  if not exists (
    select 1 from pg_indexes
    where schemaname = 'public'
      and indexname = 'shop_requests_one_pending'
      and indexdef like '%item_key%'
  ) then
    raise exception 'shop_requests_index_not_on_item_key';
  end if;
end $$;
