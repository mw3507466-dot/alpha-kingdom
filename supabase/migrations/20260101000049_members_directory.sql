-- دليل الأعضاء كان بيظهر عضو واحد بس: استعلام profiles بيفشل بصمت
-- (القراءة كانت للمسجلين بس ومن غير صلاحية أعمدة للزائر بعد 41)،
-- فالواجهة كانت تعرض حساب الجهاز المحلي بس كأنه الكل.
-- الدليل عام، فبنفتح أعمدة العرض بس للزائر والمسجل، والباقي مقفول
-- زي ما هو (المرتب وغيره مش في القائمة).

grant select (id, username, anime_nickname, title, avatar_url, last_seen,
              guild_id, rank_id, status, bio, contact, joined_at,
              pending_guild_slug, updated_at)
  on public.profiles to anon, authenticated;

-- عمود جديد بعد 41، فمحتاج صلاحية قراءة لوحده للمسجل.
grant select (username_changed_at) on public.profiles to authenticated;

-- علاقات الدليل: اسم القسم والرتبة.
grant select on public.guilds, public.rank_definitions to anon, authenticated;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles
  for select to anon, authenticated
  using (status <> 'banned' or id = auth.uid() or public.has_permission('reports.view'));

-- المبرمجين في القايمة اللي فوق، مش قسم سابع: امسح قسم programmers
-- بأمان من غير مسح حسابات. الأعضاء والإعلانات المربوطة بيه ترجع
-- من غير قسم، ومناصب القسم تتمسح، وقادة القسم بيتمسحوا cascade.
update public.profiles
set guild_id = null
where guild_id in (select id from public.guilds where slug = 'programmers');

update public.announcements
set guild_id = null
where guild_id in (select id from public.guilds where slug = 'programmers');

update public.profiles set pending_guild_slug = null where pending_guild_slug = 'programmers';

delete from public.guild_positions where guild_slug = 'programmers';
delete from public.guilds where slug = 'programmers';
