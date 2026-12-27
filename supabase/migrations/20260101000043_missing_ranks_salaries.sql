-- الرتب الناقصة من قائمة السيادة، والمرتبات للمبرمج والمؤسس ونائب المؤسس بس.
insert into public.roles (key, name_en, name_ar, level, is_system) values
  ('vice_kingdom_founder', 'Vice Founder', 'نائب المؤسس', 3, true),
  ('lord', 'Lord', 'اللورد', 4, true),
  ('vice_lord', 'Vice Lords', 'نواب اللورد', 4, true),
  ('marquis', 'Marquis', 'الماركيز', 5, true)
on conflict (key) do update
  set name_ar = excluded.name_ar, name_en = excluded.name_en, level = excluded.level;

-- نائب المؤسس زي المؤسس في الصلاحيات من غير إعدادات الموقع.
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key from public.roles r cross join public.permissions p
where r.key = 'vice_kingdom_founder' and p.key <> 'settings.manage'
on conflict do nothing;

-- اللورد زي نائب الإمبراطور، ونواب اللورد والماركيز زي أمير القسم.
insert into public.role_permissions (role_id, permission_key)
select r.id, rp.permission_key
from public.roles r
join public.roles src on src.key = case when r.key = 'lord' then 'vice_emperor' else 'admiral' end
join public.role_permissions rp on rp.role_id = src.id
where r.key in ('lord', 'vice_lord', 'marquis')
on conflict do nothing;

-- المرتبات للمبرمج والمؤسس ونائب المؤسس بس: لا نائب المبرمج ولا الإمبراطور.
delete from public.role_permissions
where permission_key = 'salaries.manage'
  and role_id in (select id from public.roles
                  where key not in ('founder', 'president', 'kingdom_founder', 'vice_kingdom_founder'));
insert into public.role_permissions (role_id, permission_key)
select id, 'salaries.manage' from public.roles
where key in ('founder', 'president', 'kingdom_founder', 'vice_kingdom_founder')
on conflict do nothing;
