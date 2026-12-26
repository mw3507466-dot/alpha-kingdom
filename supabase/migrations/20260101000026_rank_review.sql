-- Strong ranks review kick requests for lower members; ranked admins lift
-- sanctions only from lower members. Protected admins stay untouched.
create or replace function public.review_kick_request(p_id uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r kick_requests%rowtype;
begin
  select * into r from kick_requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'request_not_pending'; end if;
  if not can_kick_member(auth.uid(), r.user_id) then raise exception 'insufficient_authority'; end if;
  update kick_requests set status = case when p_approve then 'approved' else 'rejected' end,
    reviewed_by = auth.uid(), review_note = p_note, reviewed_at = now() where id = r.id;
  if p_approve then
    insert into bans (user_id, kind, reason, issued_by) values (r.user_id, 'permanent', r.reason, auth.uid());
    update profiles set status = 'banned' where id = r.user_id;
  end if;
  perform log_audit(case when p_approve then 'kick_approved' else 'kick_rejected' end,
    'kick_request', r.id::text, jsonb_build_object('note', p_note));
  perform push_notification(r.user_id, case when p_approve then 'kick_approved' else 'kick_rejected' end, jsonb_build_object('note', p_note));
  perform push_notification(r.requested_by, case when p_approve then 'kick_approved' else 'kick_rejected' end, jsonb_build_object('note', p_note));
end $$;
grant execute on function public.review_kick_request(uuid, boolean, text) to authenticated;

create or replace function public.unban_member(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_act_on_member(auth.uid(), p_user) then raise exception 'insufficient_authority'; end if;
  update bans set lifted_at = now(), lifted_by = auth.uid() where user_id = p_user and lifted_at is null;
  update profiles set status = 'active' where id = p_user and status = 'banned';
  perform log_audit('member_unbanned', 'user', p_user::text, '{}'::jsonb);
end $$;
grant execute on function public.unban_member(uuid) to authenticated;
