-- القيادة تظهر للزائر كمان، ومعاها هل صاحب اللقب حاطط رقم ولا لا
-- من غير ما الرقم نفسه يظهر لغير المبرمجين.
drop function if exists public.get_leadership();
create function public.get_leadership()
returns table (
  role_key text, name_en text, name_ar text, level smallint,
  user_id uuid, username text, anime_nickname text, contact text,
  has_contact boolean
)
language sql stable security definer set search_path = public as $$
  select r.key, r.name_en, r.name_ar, r.level, p.id, p.username, p.anime_nickname,
         case when r.key in ('founder', 'president', 'vice_founder')
              then nullif(trim(coalesce(p.contact, '')), '') end,
         nullif(trim(coalesce(p.contact, '')), '') is not null
  from roles r
  left join user_roles ur on ur.role_id = r.id
  left join profiles p on p.id = ur.user_id and p.status <> 'banned'
  order by r.level, p.anime_nickname;
$$;
revoke execute on function public.get_leadership() from public;
grant execute on function public.get_leadership() to anon, authenticated;

-- إشعار تغيير الرتبة يقول من إيه لإيه.
create or replace function public._rank_note(p_user uuid, p_note text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'note', p_note,
    'from_rank', coalesce((select rd.name_ar from rank_history h
      left join rank_definitions rd on rd.id = h.from_rank_id
      where h.user_id = p_user order by h.created_at desc limit 1), 'عضو'),
    'to_rank', coalesce((select rd.name_ar from rank_history h
      left join rank_definitions rd on rd.id = h.to_rank_id
      where h.user_id = p_user order by h.created_at desc limit 1), 'عضو'))
$$;
revoke execute on function public._rank_note(uuid, text) from public, anon, authenticated;

do $$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.admin_assign_rank(uuid,uuid,text)'::regprocedure);
  v_def := replace(v_def,
    'perform push_notification(p_user, ''rank_approved'', jsonb_build_object(''note'', p_note));',
    'perform push_notification(p_user, ''rank_approved'', _rank_note(p_user, p_note));');
  execute v_def;

  v_def := pg_get_functiondef('public.review_rank_request(uuid,boolean,text)'::regprocedure);
  v_def := replace(v_def,
    'perform push_notification(r.user_id, case when p_approve then ''rank_approved'' else ''rank_rejected'' end, jsonb_build_object(''note'', p_note));',
    'perform push_notification(r.user_id, case when p_approve then ''rank_approved'' else ''rank_rejected'' end, case when p_approve then _rank_note(r.user_id, p_note) else jsonb_build_object(''note'', p_note) end);');
  execute v_def;
end $$;
