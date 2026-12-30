-- رقم التواصل مش مقروء مباشرة، لصاحبه بس أو بالتحدث.
revoke select (contact) on public.profiles from anon, authenticated;

create or replace function public.my_contact()
returns text language sql security definer set search_path = public as $$
  select contact from profiles where id = auth.uid()
$$;
revoke all on function public.my_contact() from public, anon;
grant execute on function public.my_contact() to authenticated;

-- القيادة ما ترجعش رقم لحد، التحدث بس هو اللي يرجعه بعد الدفع أو مجاني.
do $$
declare v_def text;
begin
  select pg_get_functiondef(oid) into v_def from pg_proc
  where proname = 'get_leadership' and pronamespace = 'public'::regnamespace limit 1;
  if v_def is not null then
    v_def := regexp_replace(v_def, 'p\.contact', 'null::text', 'g');
    execute v_def;
  end if;
end $$;

-- جدول اللعبة المخفية مقفول تمامًا عن الأعضاء.
alter table public.secret_card enable row level security;
revoke all on public.secret_card from anon, authenticated;

-- سحب صلاحيات الكتابة والحذف من جدول الأعضاء عن المسجل والزائر.
revoke insert, update, delete, truncate, references, trigger on public.profiles from anon, authenticated;
grant update (contact, talk_price, bio, avatar_url, language, theme, title) on public.profiles to authenticated;

-- صلاحية الجدول كانت بتفتح contact وsalary، فبنفتح أعمدة العرض بس.
revoke select on public.profiles from authenticated;
do $$
declare v_cols text;
begin
  select string_agg(quote_ident(column_name), ', ') into v_cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'profiles'
    and column_name not in ('contact', 'salary', 'last_salary_at');
  execute format('grant select (%s) on public.profiles to authenticated', v_cols);
end $$;
