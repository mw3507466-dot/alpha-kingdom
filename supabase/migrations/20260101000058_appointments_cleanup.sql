-- تنظيف التعيينات القديمة: غوكو مؤسس، والمحميين مبرمجين بس،
-- وكل الباقي عضو لحد ما يتعين من جديد.
do $$
declare
  v_goku uuid;
begin
  select id into v_goku from public.profiles
  where status <> 'banned'
    and (anime_nickname = 'العم غوكو' or username ilike 'goku')
  order by joined_at limit 1;

  delete from public.user_roles ur
  where ur.role_id in (select id from public.roles where key not in ('admin'))
    and not (ur.user_id = v_goku
             and ur.role_id in (select id from public.roles where key = 'kingdom_founder'))
    and not (exists (select 1 from public.protected_admins pa where pa.user_id = ur.user_id)
             and ur.role_id in (select id from public.roles where key = 'founder'));

  if v_goku is not null then
    insert into public.user_roles (user_id, role_id)
    select v_goku, id from public.roles where key = 'kingdom_founder'
    on conflict do nothing;
  end if;

  insert into public.user_roles (user_id, role_id, granted_by)
  select pa.user_id, r.id, pa.user_id
  from public.protected_admins pa
  join public.roles r on r.key in ('founder', 'admin')
  on conflict do nothing;

  if to_regclass('public.guild_positions') is not null then
    begin
      alter table public.guild_positions disable trigger protected_admin_position;
    exception when undefined_object then null;
    end;
    delete from public.guild_positions
    where not (position_key = 'founder' and user_id = v_goku);
    begin
      alter table public.guild_positions enable trigger protected_admin_position;
    exception when undefined_object then null;
    end;
  end if;
end $$;
