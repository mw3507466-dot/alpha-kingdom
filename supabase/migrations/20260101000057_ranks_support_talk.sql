-- الرتب والدعم والتحدث: مفيش رئيس، المؤسس غوكو، المبرمجين حوده وكيان
-- تحت في العرض وهم الأقوى والمحميين، وباقي التعيينات ترجع عضو لحد
-- ما الموقع يتظبط. التصفير بيحصل مرة واحدة بس بعلامة في الإعدادات.

-- 1) أسماء المناصب: المبرمجين بدل الرئيس ونائبه، وأمير من غير قسم.
update public.roles set name_ar = 'المبرمجين', name_en = 'Programmers'
where key in ('founder', 'president', 'vice_founder');
update public.roles set name_ar = 'أمير', name_en = 'Prince' where key = 'admiral';
update public.roles set name_ar = 'نواب الإمبراطور', name_en = 'Vice Emperors'
where key = 'vice_emperor';

-- 2) كل رتب القائمة موجودة في القيادة عشان الناس تتعيّن عليها.
insert into public.roles (key, name_en, name_ar, level, is_system) values
  ('kingdom_founder', 'Founder', 'المؤسس', 2, true),
  ('vice_kingdom_founder', 'Vice Founder', 'نائب المؤسس', 3, true),
  ('emperor', 'Emperor', 'الإمبراطور', 2, true),
  ('vice_emperor', 'Vice Emperors', 'نواب الإمبراطور', 3, true),
  ('lord', 'Lord', 'اللورد', 4, true),
  ('vice_lord', 'Vice Lords', 'نواب اللورد', 5, true),
  ('marquis', 'Marquis', 'الماركيز', 5, true),
  ('vice_marquis', 'Vice Marquises', 'نواب الماركيز', 6, true),
  ('gorosei', 'Gorosei', 'الجيروسي', 6, true),
  ('dream_lord', 'Dream Sector Lord', 'لورد قطاع دريم', 7, true),
  ('vice_gorosei', 'Vice Gorosei', 'نواب الجيروسي', 8, true),
  ('count', 'Count', 'الكونت', 8, true),
  ('vice_counts', 'Vice Counts', 'نواب الكونت', 9, true),
  ('yonko', 'Yonko', 'اليونكو', 9, true),
  ('quincy', 'Quincy', 'الكوينشي', 9, true),
  ('sinoso', 'Sinoso', 'سينوسو', 10, true),
  ('king', 'King', 'الملك KING', 10, true),
  ('vice_kings', 'Vice Kings', 'نواب الملك', 11, true),
  ('princes', 'Princes', 'الأمراء', 11, true),
  ('vice_princes', 'Vice Princes', 'نواب الأمراء', 12, true),
  ('admiral', 'Prince', 'أمير', 4, true)
on conflict (key) do update
  set name_ar = excluded.name_ar, name_en = excluded.name_en, level = excluded.level;

-- صلاحيات الجيروسية والملكية أدمن خفيف، والنواب زي الأمير.
insert into public.role_permissions (role_id, permission_key)
select r.id, rp.permission_key
from public.roles r
join public.roles src on src.key = case
  when r.key in ('gorosei', 'dream_lord', 'count', 'king') then 'vice_emperor'
  else 'admiral' end
join public.role_permissions rp on rp.role_id = src.id
where r.key in ('vice_marquis', 'gorosei', 'dream_lord', 'vice_gorosei', 'count',
                'vice_counts', 'yonko', 'quincy', 'sinoso', 'king', 'vice_kings',
                'princes', 'vice_princes')
on conflict do nothing;

-- ترتيب المناصب مع نواب الماركيز في مكانهم.
create or replace function public.position_rank_order(p_key text) returns int
language sql immutable as $$
  select case p_key
    when 'programmer' then 1 when 'vice_programmer' then 2
    when 'founder' then 3 when 'vice_founder' then 4 when 'emperor' then 5
    when 'vice_emperor' then 6 when 'lord' then 7 when 'vice_lord' then 8
    when 'marquis' then 9 when 'vice_marquis' then 10 when 'gorosei' then 11
    when 'dream_lord' then 12 when 'vice_gorosei' then 13 when 'count' then 14
    when 'vice_counts' then 15 when 'yonko' then 16 when 'quincy' then 17
    when 'sinoso' then 18 when 'king' then 19 when 'vice_kings' then 20
    when 'princes' then 21 when 'vice_princes' then 22 end;
$$;

create or replace function public.is_light_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(user_position_order(p_user), 99) between 11 and 22;
$$;

create or replace function public.is_strong_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_protected_admin(p_user) or is_president(p_user)
    or coalesce(user_position_order(p_user), 99) <= 10;
$$;

-- 3) السلم المرقم يقف عند أدميرال، والأول عضو.
insert into public.rank_definitions (level, name_en, name_ar) values
  (1, 'Member', 'عضو'), (2, 'Flag Bearer', 'حامل راية'), (3, 'Banner Bearer', 'حامل بيرق'),
  (4, 'Lieutenant', 'ملازم'), (5, 'Shichibukai', 'تشيبوكاي'), (6, 'Commodore', 'عميد'),
  (7, 'Vice Admiral', 'نائب أدميرال'), (8, 'Admiral', 'أدميرال')
on conflict (level) do update set name_ar = excluded.name_ar, name_en = excluded.name_en;

-- 4) تصفير التعيينات مرة واحدة: غوكو يفضل مؤسس، والمحميين مبرمجين،
-- وباقي الناس عضو. إعادة تشغيل الملف ما تمسحش تعيينات جديدة.
do $$
declare
  v_goku uuid;
  v_member uuid;
  v_admiral uuid;
begin
  if exists (select 1 from public.system_settings where key = 'migration_57_reset') then
    return;
  end if;

  select id into v_member from public.rank_definitions where level = 1;
  select id into v_admiral from public.rank_definitions where level = 8;
  select id into v_goku from public.profiles
  where status <> 'banned'
    and (anime_nickname = 'العم غوكو' or username ilike 'goku')
  order by joined_at limit 1;

  -- مناصب الأقسام كلها تفضى، والمؤسس يرجع لغوكو لو حسابه موجود.
  if to_regclass('public.guild_positions') is not null then
    begin
      alter table public.guild_positions disable trigger protected_admin_position;
    exception when undefined_object then null;
    end;
    delete from public.guild_positions;
    if v_goku is not null then
      insert into public.guild_positions (guild_slug, position_key, holder_name, user_id)
      select 'zero', 'founder', username, id from public.profiles where id = v_goku
      on conflict (guild_slug, position_key, holder_name) do nothing;
    end if;
    begin
      alter table public.guild_positions enable trigger protected_admin_position;
    exception when undefined_object then null;
    end;
  end if;

  -- الأدوار: المحميين يفضلوا، وغوكو مؤسس، والباقي يتشال.
  delete from public.user_roles ur
  where not exists (select 1 from public.protected_admins pa where pa.user_id = ur.user_id)
    and not (ur.user_id = v_goku
             and ur.role_id in (select id from public.roles where key = 'kingdom_founder'));
  if v_goku is not null then
    insert into public.user_roles (user_id, role_id)
    select v_goku, id from public.roles where key = 'kingdom_founder'
    on conflict do nothing;
  end if;
  -- المحميين مبرمجين محميين دايمًا.
  insert into public.user_roles (user_id, role_id, granted_by)
  select pa.user_id, r.id, pa.user_id
  from public.protected_admins pa
  join public.roles r on r.key in ('founder', 'admin')
  on conflict do nothing;

  -- الرتبة المرقمة: الكل عضو، والمحميين أدميرال أعلى السلم.
  begin
    alter table public.profiles disable trigger protected_admin_profile;
  exception when undefined_object then null;
  end;
  update public.profiles p set rank_id = v_member
  where not exists (select 1 from public.protected_admins pa where pa.user_id = p.id);
  update public.profiles p set rank_id = v_admiral
  where exists (select 1 from public.protected_admins pa where pa.user_id = p.id);
  begin
    alter table public.profiles enable trigger protected_admin_profile;
  exception when undefined_object then null;
  end;
  delete from public.rank_definitions where level > 8;

  -- روابط جروبات الأقسام وبطاقات الدعم تتمسح.
  update public.guilds set whatsapp_url = null where whatsapp_url is not null;
  delete from public.support_contacts;

  insert into public.system_settings (key, value)
  values ('migration_57_reset', jsonb_build_object('done_at', now()))
  on conflict (key) do nothing;
end $$;

-- 5) القيادة من مصدر واحد، مع اليوزر والرقم اللي صاحبه حطه بنفسه.
drop function if exists public.get_leadership();
create function public.get_leadership()
returns table (
  role_key text, name_en text, name_ar text, level smallint,
  user_id uuid, username text, anime_nickname text, contact text
)
language sql stable security definer set search_path = public as $$
  select r.key, r.name_en, r.name_ar, r.level, p.id, p.username, p.anime_nickname,
         case when r.key in ('founder', 'president', 'vice_founder')
              then nullif(trim(coalesce(p.contact, '')), '') end
  from roles r
  left join user_roles ur on ur.role_id = r.id
  left join profiles p on p.id = ur.user_id and p.status <> 'banned'
  where auth.uid() is not null
  order by r.level, p.anime_nickname;
$$;
revoke execute on function public.get_leadership() from public, anon;
grant execute on function public.get_leadership() to authenticated;

-- 6) التحدث مع صاحب لقب بـ5000: الرقم الأول، وبعدين الخصم.
-- الدفع مرة واحدة لكل صاحب لقب، وبعدها الرقم يظهر من غير خصم تاني.
create table if not exists public.talk_contacts (
  user_id uuid not null references public.profiles(id),
  target_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (user_id, target_id)
);
alter table public.talk_contacts enable row level security;
revoke all on public.talk_contacts from anon, authenticated;
create or replace function public.talk_to_leader(p_user uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_contact text;
  v_balance bigint;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_user is null or p_user = v_uid then raise exception 'same_user'; end if;
  if not exists (
    select 1 from user_roles ur join roles r on r.id = ur.role_id
    where ur.user_id = p_user and r.key in (
      'founder', 'president', 'vice_founder', 'kingdom_founder', 'vice_kingdom_founder',
      'emperor', 'vice_emperor', 'lord', 'vice_lord', 'marquis', 'vice_marquis',
      'gorosei', 'dream_lord', 'vice_gorosei', 'count', 'vice_counts', 'yonko',
      'quincy', 'sinoso', 'king', 'vice_kings', 'princes', 'vice_princes', 'admiral')
  ) then
    raise exception 'contact_unavailable';
  end if;
  select nullif(trim(coalesce(contact, '')), '') into v_contact
  from profiles where id = p_user and status = 'active';
  if v_contact is null
     or not (v_contact ~* '^https://wa\.me/[0-9]{7,15}([?].*)?$'
             or v_contact ~* '^https://api\.whatsapp\.com/send\?phone=[0-9]{7,15}([&].*)?$'
             or v_contact ~* '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,}([?].*)?$'
             or v_contact ~ '^@[A-Za-z0-9._]{3,35}$'
             or v_contact ~ '^\+?[0-9][0-9 -]{6,18}[0-9]$') then
    raise exception 'contact_unavailable';
  end if;
  if exists (select 1 from talk_contacts
             where user_id = v_uid and target_id = p_user) then
    return v_contact;
  end if;

  select balance into v_balance from wallets where user_id = v_uid for update;
  if v_balance is null or v_balance < 5000 then
    raise exception 'insufficient_balance';
  end if;
  insert into talk_contacts (user_id, target_id) values (v_uid, p_user);
  update wallets set balance = balance - 5000, updated_at = now() where user_id = v_uid;
  insert into transactions (from_user, amount, kind, note, created_by)
  values (v_uid, 5000, 'adjustment', 'talk_to_leader', v_uid);
  perform log_audit('talk_to_leader', 'user', p_user::text,
                    jsonb_build_object('price', 5000));
  return v_contact;
end $$;
revoke execute on function public.talk_to_leader(uuid) from public, anon;
grant execute on function public.talk_to_leader(uuid) to authenticated;

-- 7) إبلاغ عدى عليه يومين من غير رد: رسالة دعم مرة واحدة بس.
create or replace function public.check_stale_reports() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_count int := 0;
  v_report record;
begin
  if v_uid is null then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('stale_reports:' || v_uid::text));
  for v_report in
    select r.id from reports r
    where r.reporter_id = v_uid
      and r.status in ('new', 'under_review')
      and r.resolution_notes is null
      and r.resolved_at is null
      and r.created_at < now() - interval '2 days'
      and not exists (
        select 1 from notifications n
        where n.user_id = v_uid and n.type = 'report_stale_support'
          and n.params ->> 'report_id' = r.id::text)
  loop
    perform push_notification(v_uid, 'report_stale_support',
      jsonb_build_object('report_id', v_report.id,
        'url', 'https://chat.whatsapp.com/FZnGLyUQuvfH9QrDZocl9N?s=cl&p=a&iam=2'));
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke execute on function public.check_stale_reports() from public, anon;
grant execute on function public.check_stale_reports() to authenticated;

-- 8) رابط صحيفة المملكة في قاعدة البيانات، يظهر لكل الناس.
create table if not exists public.kingdom_links (
  key text primary key,
  value text not null default '',
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);
alter table public.kingdom_links enable row level security;
drop policy if exists kingdom_links_read on public.kingdom_links;
create policy kingdom_links_read on public.kingdom_links
  for select to anon, authenticated using (true);
revoke all on public.kingdom_links from anon, authenticated;
grant select on public.kingdom_links to anon, authenticated;

create or replace function public.set_kingdom_link(p_key text, p_value text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null
     or not (is_protected_admin(auth.uid()) or has_permission('settings.manage')) then
    raise exception 'forbidden';
  end if;
  if p_key <> 'newspaper' then raise exception 'invalid_link'; end if;
  if coalesce(trim(p_value), '') <> ''
     and trim(p_value) !~ '^https://(chat\.whatsapp\.com|wa\.me)/' then
    raise exception 'invalid_url';
  end if;
  insert into kingdom_links (key, value, updated_by, updated_at)
  values (p_key, trim(coalesce(p_value, '')), auth.uid(), now())
  on conflict (key) do update
    set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  perform log_audit('kingdom_link_set', 'link', p_key, '{}'::jsonb);
end $$;
revoke execute on function public.set_kingdom_link(text, text) from public, anon;
grant execute on function public.set_kingdom_link(text, text) to authenticated;

-- 9) إجماليات الرئيسية للزائر من غير فتح المحافظ أو الأدوار.
create or replace function public.kingdom_totals() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'admins', (
      select count(distinct user_id) from (
        select user_id from user_roles
        union
        select user_id from guild_leaders where is_active
      ) admins),
    'points', (select coalesce(sum(balance), 0) from wallets));
$$;
revoke execute on function public.kingdom_totals() from public;
grant execute on function public.kingdom_totals() to anon, authenticated;

-- 10) ألعاب المهارة الجديدة بنفس حدود اليوم والمكسب.
create or replace function public.settle_skill_game(p_game text, p_score bigint, p_reward bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance bigint; v_today_total bigint; v_today_tries bigint;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_game not in ('penalty', 'target', 'memory', 'reaction', 'dodge',
                    'math', 'sequence', 'typing') then
    raise exception 'invalid_game';
  end if;
  if p_score is null or p_score < 0 or p_score > 2000
     or p_reward is null or p_reward < 0 or p_reward > 60 then
    raise exception 'invalid_amount';
  end if;
  perform 1 from wallets where user_id = v_uid for update;
  select count(*) into v_today_tries
    from game_results where user_id = v_uid and game = p_game
      and (created_at at time zone 'Africa/Cairo')::date = _cairo_today();
  if v_today_tries >= 5 then raise exception 'daily_attempts_used'; end if;
  select coalesce(sum(payout), 0) into v_today_total
    from game_results where user_id = v_uid
      and game in ('penalty', 'target', 'memory', 'reaction', 'dodge',
                   'math', 'sequence', 'typing')
      and (created_at at time zone 'Africa/Cairo')::date = _cairo_today();
  if v_today_total + p_reward > 300 then raise exception 'daily_cap_reached'; end if;
  update wallets set balance = balance + p_reward, updated_at = now()
    where user_id = v_uid returning balance into v_balance;
  if v_balance is null then raise exception 'wallet_missing'; end if;
  insert into game_results (user_id, game, bet, payout, score)
  values (v_uid, p_game, 0, p_reward, p_score);
  if p_reward > 0 then
    insert into transactions (to_user, amount, kind, note, created_by)
    values (v_uid, p_reward, 'game', p_game, v_uid);
  end if;
  return v_balance;
end $$;
revoke execute on function public.settle_skill_game(text, bigint, bigint) from public, anon;
grant execute on function public.settle_skill_game(text, bigint, bigint) to authenticated;

-- تأكيد أخير: مفيش رئيس، والسلم واقف عند أدميرال، والدوال موجودة.
do $$
begin
  if exists (select 1 from public.roles where name_ar like '%رئيس%') then
    raise exception 'president_name_left';
  end if;
  if exists (select 1 from public.rank_definitions where level > 8) then
    raise exception 'ladder_above_admiral';
  end if;
  if (select count(*) from public.roles where key in (
      'kingdom_founder', 'vice_kingdom_founder', 'vice_marquis', 'gorosei',
      'dream_lord', 'vice_gorosei', 'count', 'vice_counts', 'yonko', 'quincy',
      'sinoso', 'king', 'vice_kings', 'princes', 'vice_princes')) <> 15 then
    raise exception 'missing_ranks';
  end if;
  if to_regprocedure('public.talk_to_leader(uuid)') is null
     or to_regprocedure('public.check_stale_reports()') is null
     or to_regprocedure('public.kingdom_totals()') is null
     or to_regprocedure('public.set_kingdom_link(text,text)') is null then
    raise exception 'missing_functions';
  end if;
end $$;
