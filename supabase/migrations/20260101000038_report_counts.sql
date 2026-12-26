-- عداد بلاغات كل الأعضاء مرة واحدة لقائمة الأعضاء.
create or replace function public.report_counts()
returns table (user_id uuid, total int)
language sql stable security definer set search_path = public as $$
  select reported_user_id, count(*)::int
  from reports
  where reported_user_id is not null
    and status in ('new', 'under_review', 'accepted')
  group by reported_user_id;
$$;
grant execute on function public.report_counts() to authenticated;
