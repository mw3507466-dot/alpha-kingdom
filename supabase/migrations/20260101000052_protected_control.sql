-- سيطرة المحميين الاتنين (حوده وكيان) على كل حاجة.
-- 1) لوحة سيطرة ليهم بس. 2) صلاحية كاملة على السيرفر حتى لو رتبتهم
-- اتغيرت، ومحدش يعاقبهم أو يشيل حمايتهم، ولا هم يشيلوا حماية بعض.
-- 3) سجل تدقيق بالإجراءات الإدارية، يتشاف في اللوحة ليهم بس،
-- وما يتمسحش ولا يتعدل من الواجهة.

-- الواجهة تسأل السيرفر: أنا محمي؟
create or replace function public.am_i_protected() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_protected_admin(auth.uid());
$$;
revoke execute on function public.am_i_protected() from public, anon;
grant execute on function public.am_i_protected() to authenticated;

-- الصلاحية الكاملة مربوطة بالحماية نفسها، مش بالرتبة ولا المنصب.
-- لو رتبة المحمي اتغيرت أو منصبه اتشال، صلاحيته تفضل كاملة.
create or replace function public.has_permission(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_protected_admin(auth.uid())
    or public.is_strong_admin(auth.uid())
    or exists (
      select 1 from user_roles ur
      join role_permissions rp on rp.role_id = ur.role_id
      where ur.user_id = auth.uid() and rp.permission_key = p_key);
$$;

create or replace function public.is_strong_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_protected_admin(p_user) or public.is_president(p_user)
    or coalesce(public.user_position_order(p_user), 99) <= 9;
$$;

create or replace function public.is_admin_user(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_protected_admin(p_user) or public.is_strong_admin(p_user)
    or exists (
      select 1 from user_roles ur join roles r on r.id = ur.role_id
      where ur.user_id = p_user and r.level <= 5)
    or exists (select 1 from guild_leaders where user_id = p_user and is_active);
$$;

-- الحماية ما تتشالش خالص: لا من حد تاني، ولا من المحمي التاني، ولا من صاحبها.
create or replace function public.protect_protected_admins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'founder_protected';
end $$;
drop trigger if exists protect_protected_admins on public.protected_admins;
create trigger protect_protected_admins
before update or delete on public.protected_admins
for each row execute function public.protect_protected_admins();
revoke all on public.protected_admins from anon, authenticated;

-- المحمي ما يتعاقبش: حسابه ما يتحظرش ولا يتقيد ولا يتمسح،
-- ورتبته ما تنزلش، مهما كان اللي بيحاول.
create or replace function public.protect_admin_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_old_level int; v_new_level int;
begin
  if tg_op = 'DELETE' then
    if public.is_protected_admin(old.id) then raise exception 'founder_protected'; end if;
    return old;
  end if;
  if public.is_protected_admin(old.id) then
    if new.status <> 'active' then raise exception 'founder_protected'; end if;
    select level into v_old_level from rank_definitions where id = old.rank_id;
    select level into v_new_level from rank_definitions where id = new.rank_id;
    if coalesce(v_new_level, 0) < coalesce(v_old_level, 0) then
      raise exception 'founder_protected';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists protected_admin_profile on public.profiles;
create trigger protected_admin_profile
before update or delete on public.profiles
for each row execute function public.protect_admin_profile();

-- ولا إنذار ولا حظر يتحط على محمي من أي دالة أو كتابة مباشرة.
create or replace function public.protect_admin_sanction() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_protected_admin(new.user_id) then
    raise exception 'founder_protected';
  end if;
  return new;
end $$;
drop trigger if exists protect_admin_sanction on public.bans;
create trigger protect_admin_sanction
before insert on public.bans
for each row execute function public.protect_admin_sanction();
drop trigger if exists protect_admin_warning on public.warnings;
create trigger protect_admin_warning
before insert on public.warnings
for each row execute function public.protect_admin_sanction();

-- سجل التدقيق: المحميين الاتنين بس اللي يشوفوه،
-- ومفيش كتابة ولا تعديل ولا مسح من الواجهة لأي حد.
alter table public.administration_audit_logs enable row level security;
revoke insert, update, delete on public.administration_audit_logs from anon, authenticated;
grant select on public.administration_audit_logs to authenticated;
drop policy if exists audit_read on public.administration_audit_logs;
create policy audit_read on public.administration_audit_logs
  for select to authenticated
  using (public.is_protected_admin(auth.uid()));

create or replace function public.audit_log_immutable() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'audit_log_immutable';
end $$;
drop trigger if exists audit_log_immutable on public.administration_audit_logs;
create trigger audit_log_immutable
before update or delete on public.administration_audit_logs
for each row execute function public.audit_log_immutable();

-- طلبات المتجر تدخل السجل: مين طلب ومين نفذ أو رفض وامتى.
create or replace function public.log_shop_request() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_audit('shop_request_created', 'shop_request', new.id::text,
      jsonb_build_object('item', new.item_key, 'price', new.price));
  elsif new.status is distinct from old.status then
    perform public.log_audit('shop_request_' || new.status, 'shop_request', new.id::text,
      jsonb_build_object('item', new.item_key, 'price', new.price,
                         'owner', new.user_id));
  end if;
  return new;
end $$;
drop trigger if exists log_shop_request on public.shop_requests;
create trigger log_shop_request
after insert or update on public.shop_requests
for each row execute function public.log_shop_request();

-- لوحة السيطرة تشوف كل حاجة من مكان واحد: الأعضاء ونقاطهم
-- والطلبات المستنية والبلاغات المفتوحة وآخر السجل.
-- الدالة للمحميين بس، وغيرهم ياخد forbidden.
create or replace function public.control_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_result jsonb;
begin
  if not public.is_protected_admin(auth.uid()) then
    raise exception 'forbidden';
  end if;
  select jsonb_build_object(
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'username', p.username, 'nickname', p.anime_nickname,
        'status', p.status, 'balance', coalesce(w.balance, 0),
        'guild', g.name, 'rank', rd.name_ar,
        'protected', public.is_protected_admin(p.id),
        'joined_at', p.joined_at) order by p.joined_at)
      from profiles p
      left join wallets w on w.user_id = p.id
      left join guilds g on g.id = p.guild_id
      left join rank_definitions rd on rd.id = p.rank_id), '[]'::jsonb),
    'shop_requests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sr.id, 'item_key', sr.item_key, 'price', sr.price,
        'detail', sr.detail, 'created_at', sr.created_at,
        'username', p.username) order by sr.created_at)
      from shop_requests sr join profiles p on p.id = sr.user_id
      where sr.status = 'pending'), '[]'::jsonb),
    'reports', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'category', r.category, 'description', r.description,
        'status', r.status, 'created_at', r.created_at,
        'reporter', rp.username, 'reported', dp.username)
        order by r.created_at desc)
      from reports r
      left join profiles rp on rp.id = r.reporter_id
      left join profiles dp on dp.id = r.reported_user_id
      where r.status in ('new', 'under_review')), '[]'::jsonb),
    'audit', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'action', a.action, 'target_type', a.target_type,
        'target_id', a.target_id, 'details', a.details,
        'created_at', a.created_at, 'actor', ap.username)
        order by a.created_at desc)
      from (select * from administration_audit_logs
            order by created_at desc limit 100) a
      left join profiles ap on ap.id = a.actor_id), '[]'::jsonb)
  ) into v_result;
  return v_result;
end $$;
revoke execute on function public.control_overview() from public, anon;
grant execute on function public.control_overview() to authenticated;
