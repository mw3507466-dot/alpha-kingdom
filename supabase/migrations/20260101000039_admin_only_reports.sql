-- الإبلاغ للأدمن بس، العضو العادي ما يقدرش يبلغ.
create or replace function public.submit_report(p_reported uuid, p_category text, p_description text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_active_member() then raise exception 'account_restricted'; end if;
  if not is_admin_user(auth.uid()) then raise exception 'forbidden'; end if;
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
