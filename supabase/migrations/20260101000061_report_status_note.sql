-- صاحب البلاغ يوصله إشعار كل ما حالة بلاغه تتغير.
create or replace function public.update_report(p_id uuid, p_status text, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
declare v_reporter uuid; v_reported uuid; v_old text;
begin
  if not has_permission('reports.manage') or not is_active_member() then
    raise exception 'forbidden';
  end if;
  select reporter_id, reported_user_id, status into v_reporter, v_reported, v_old
    from reports where id = p_id for update;
  if not found then raise exception 'report_not_found'; end if;
  if auth.uid() in (v_reporter, v_reported) then raise exception 'conflict_of_interest'; end if;
  update reports set status = p_status, resolution_notes = p_notes,
    assigned_to = coalesce(assigned_to, auth.uid()),
    resolved_at = case when p_status in ('accepted','rejected','closed') then now() else null end
    where id = p_id;
  if v_reporter is not null and p_status is distinct from v_old then
    perform push_notification(v_reporter, 'report_status',
      jsonb_build_object('report_id', p_id, 'status', p_status));
  end if;
  perform log_audit('report_updated', 'report', p_id::text, jsonb_build_object('status', p_status));
end $$;
revoke execute on function public.update_report(uuid, text, text) from public, anon;
grant execute on function public.update_report(uuid, text, text) to authenticated;
