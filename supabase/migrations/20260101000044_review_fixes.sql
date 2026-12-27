-- إصلاحات مراجعة شاملة: المرتبات، مطالبة الرئيس، سؤال اليوم، الدخول بالاسم.

-- 1) المرتبات للمبرمج والمؤسس ونائب المؤسس بس، من غير بوابات عامة.
create or replace function public.can_manage_salaries(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles ur join roles r on r.id = ur.role_id
    where ur.user_id = p_user
      and r.key in ('founder', 'president', 'kingdom_founder', 'vice_kingdom_founder'));
$$;
revoke execute on function public.can_manage_salaries(uuid) from public, anon;
grant execute on function public.can_manage_salaries(uuid) to authenticated;

create or replace function public.set_member_salary(p_user uuid, p_amount bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_manage_salaries(auth.uid()) then raise exception 'forbidden'; end if;
  if p_user = auth.uid() and not is_protected_admin(auth.uid()) then
    raise exception 'cannot_modify_self';
  end if;
  if p_amount is null or p_amount < 0 then raise exception 'invalid_amount'; end if;
  update profiles set salary = p_amount where id = p_user;
  if not found then raise exception 'user_not_found'; end if;
  perform log_audit('salary_set', 'user', p_user::text, jsonb_build_object('amount', p_amount));
end $$;
grant execute on function public.set_member_salary(uuid, bigint) to authenticated;

do $$
declare v_def text;
begin
  foreach v_def in array array[
    pg_get_functiondef('public.pay_salary(uuid)'::regprocedure),
    pg_get_functiondef('public.pay_salaries()'::regprocedure)
  ] loop
    v_def := replace(v_def,
      'has_permission(''salaries.manage'') or is_president(auth.uid())',
      'can_manage_salaries(auth.uid())');
    execute v_def;
  end loop;
end $$;

-- 2) الدخول العادي مش محاولة فاشلة: مفيش قفل من كلمات سر الحسابات العادية.
create or replace function public.claim_president(p_code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare v_uid uuid := auth.uid(); v_hash text; v_role uuid; v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_code is null or char_length(p_code) < 12 then return false; end if;
  select hash into v_hash from president_secret;
  select id into v_role from roles where key = 'president';
  if v_hash is null or exists (select 1 from user_roles where user_id = v_uid and role_id = v_role) then
    return false;
  end if;
  if crypt(p_code, v_hash) <> v_hash then return false; end if;
  insert into user_roles (user_id, role_id, granted_by) values (v_uid, v_role, v_uid)
  on conflict do nothing;
  select username into v_name from profiles where id = v_uid;
  insert into guild_positions (guild_slug, position_key, holder_name, user_id)
  values ('zero', 'programmer', v_name, v_uid)
  on conflict (guild_slug, position_key, holder_name) do update set user_id = excluded.user_id;
  perform log_audit('president_claimed', 'user', v_uid::text, '{}'::jsonb);
  return true;
end $$;
revoke execute on function public.claim_president(text) from public, anon;
grant execute on function public.claim_president(text) to authenticated;

-- 3) سؤال اليوم ثابت طول اليوم حتى لو الأدمن زوّد أسئلة.
create table if not exists public.daily_question_days (
  day date primary key,
  question_id bigint not null references public.daily_questions(id)
);
alter table public.daily_question_days enable row level security;
revoke all on public.daily_question_days from anon, authenticated;

create or replace function public._daily_question_for(p_date date)
returns public.daily_questions language plpgsql security definer set search_path = public as $$
declare v_q public.daily_questions%rowtype;
begin
  select q.* into v_q from daily_question_days d
  join daily_questions q on q.id = d.question_id where d.day = p_date;
  if found then return v_q; end if;
  select * into v_q from daily_questions order by id
  offset (extract(epoch from p_date)::bigint / 86400) % (select count(*) from daily_questions)
  limit 1;
  insert into daily_question_days (day, question_id) values (p_date, v_q.id)
  on conflict (day) do nothing;
  select q.* into v_q from daily_question_days d
  join daily_questions q on q.id = d.question_id where d.day = p_date;
  return v_q;
end $$;
revoke execute on function public._daily_question_for(date) from public, anon, authenticated;

-- 4) الدخول بالاسم لأصحاب الإيميل الحقيقي: عبّي صفوف الدخول الناقصة.
insert into public.username_logins (username_lower, user_id, login_email)
select lower(p.username), p.id, u.email
from public.profiles p join auth.users u on u.id = p.id
where u.email is not null
on conflict (username_lower) do nothing;

create or replace function public.login_alias(p_username text) returns text
language sql stable security definer set search_path = public as $$
  select login_email from username_logins
  where username_lower = lower(trim(coalesce(p_username, '')));
$$;
grant execute on function public.login_alias(text) to anon, authenticated;
