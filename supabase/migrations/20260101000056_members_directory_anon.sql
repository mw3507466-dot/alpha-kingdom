-- دليل الأعضاء مش بيحمل للزائر: anon معندوش قراءة على profiles
-- ومفيش سياسة قراءة له، فالاستعلام بيقع بـ permission denied.
-- الدليل عام، فبنفتح أعمدة العرض بس للزائر، والمحظور ما يظهرش.
-- باقي الأعمدة، زي المرتب، تفضل مقفولة زي ما هي.

-- صلاحية قراءة أعمدة العرض الموجودة فعلًا، عشان عمود ناقص
-- في شكل القاعدة الحالي ما يوقعش التعديل كله.
do $$
declare
  v_col text;
  v_cols text[] := array[
    'id', 'username', 'anime_nickname', 'title', 'avatar_url',
    'last_seen', 'guild_id', 'rank_id', 'status', 'bio', 'contact',
    'joined_at', 'pending_guild_slug', 'updated_at'
  ];
begin
  foreach v_col in array v_cols loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'profiles'
        and column_name = v_col
    ) then
      execute format(
        'grant select (%I) on public.profiles to anon, authenticated', v_col);
    end if;
  end loop;
end $$;

-- اسم القسم والرتبة في الدليل.
grant select on public.guilds, public.rank_definitions to anon, authenticated;

alter table public.profiles enable row level security;

-- سياسة الزائر لوحدها، من غير ما نلمس سياسات المسجلين.
drop policy if exists profiles_read_anon on public.profiles;
create policy profiles_read_anon on public.profiles
  for select to anon
  using (status <> 'banned');

-- تأكيد أخير: الزائر يقدر يقرأ أعمدة الدليل، والسياسة موجودة.
do $$
begin
  if not has_column_privilege('anon', 'public.profiles', 'username', 'select')
     or not has_column_privilege('anon', 'public.profiles', 'status', 'select') then
    raise exception 'profiles_anon_select_missing';
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles'
      and policyname = 'profiles_read_anon'
      and 'anon' = any (roles)
  ) then
    raise exception 'profiles_read_anon_missing';
  end if;
end $$;
