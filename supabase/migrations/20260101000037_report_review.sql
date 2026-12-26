-- البلاغ يتسجل على العضو، وشراء مراجعة البلاغ ينقص واحد.

update public.shop_services
set name_ar = 'مراجعة البلاغ', name_en = 'Report review'
where key = 'warning_review';

create or replace function public.report_count(p_user uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from reports
  where reported_user_id = p_user and status in ('new', 'under_review', 'accepted');
$$;
grant execute on function public.report_count(uuid) to authenticated;

create or replace function public.submit_report(p_reported uuid, p_category text, p_description text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_active_member() then raise exception 'account_restricted'; end if;
  if p_reported is not null and p_reported = auth.uid() then
    raise exception 'cannot_report_self';
  end if;
  if p_reported is not null and exists (
    select 1 from reports
    where reporter_id = auth.uid() and reported_user_id = p_reported
      and status in ('new', 'under_review', 'accepted')
  ) then
    raise exception 'already_reported';
  end if;
  insert into reports (reporter_id, reported_user_id, category, description)
  values (auth.uid(), p_reported, p_category, trim(p_description));
  if p_reported is not null then
    perform push_notification(p_reported, 'report_recorded',
      jsonb_build_object('count', report_count(p_reported)));
  end if;
end $$;
grant execute on function public.submit_report(uuid, text, text) to authenticated;

create or replace function public.buy_shop_item(p_key text, p_price bigint, p_title text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_price bigint; v_balance bigint; v_report uuid; v_warning uuid;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  select price into v_price from shop_services where key = p_key;
  if v_price is null then raise exception 'invalid_amount'; end if;
  if p_key = 'warning_review' then
    select id into v_report from reports
    where reported_user_id = v_uid and status in ('new', 'under_review', 'accepted')
    order by created_at asc limit 1;
    if v_report is null then
      select id into v_warning from warnings where user_id = v_uid
      order by created_at asc limit 1;
    end if;
    if v_report is null and v_warning is null then raise exception 'no_reports'; end if;
  end if;
  update wallets set balance = balance - v_price, updated_at = now()
    where user_id = v_uid and balance >= v_price returning balance into v_balance;
  if v_balance is null then raise exception 'insufficient_funds'; end if;
  insert into shop_purchases (user_id, item_key, price) values (v_uid, p_key, v_price);
  insert into transactions (from_user, amount, kind, note, created_by)
  values (v_uid, v_price, 'adjustment', 'shop:' || p_key, v_uid);
  if v_report is not null then
    update reports set status = 'closed', resolution_notes = 'مراجعة مدفوعة',
      resolved_at = now() where id = v_report;
  elsif v_warning is not null then
    delete from warnings where id = v_warning;
  end if;
  return v_balance;
end $$;
grant execute on function public.buy_shop_item(text, bigint, text) to authenticated;
