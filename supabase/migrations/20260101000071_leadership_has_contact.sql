-- has_contact كانت بترجع false رغم الرقم محفوظ.
drop function if exists public.get_leadership();
create function public.get_leadership()
returns table (
  role_key text, name_en text, name_ar text, level smallint,
  user_id uuid, username text, anime_nickname text, contact text,
  has_contact boolean, talk_price bigint
)
language sql stable security definer set search_path = public as $$
  select r.key, r.name_en, r.name_ar, r.level, p.id, p.username, p.anime_nickname,
         case when r.key in ('founder', 'president', 'vice_founder')
              then nullif(trim(coalesce(p.contact, '')), '') end,
         nullif(trim(coalesce(p.contact, '')), '') is not null,
         coalesce(p.talk_price, 5000)
  from roles r
  left join user_roles ur on ur.role_id = r.id
  left join profiles p on p.id = ur.user_id and p.status <> 'banned'
  order by r.level, p.anime_nickname;
$$;
revoke execute on function public.get_leadership() from public;
grant execute on function public.get_leadership() to anon, authenticated;
