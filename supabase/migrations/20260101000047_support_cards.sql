-- بطاقات الدعم: كل رتبة من الستة الكبار تضيف بطاقتها وتعدّلها وتمسحها بنفسها.
alter table public.support_contacts
  add column if not exists owner_id uuid references public.profiles(id) on delete cascade,
  add column if not exists note_ar text,
  add column if not exists note_en text;

-- بطاقة واحدة لكل صاحب.
create unique index if not exists support_contacts_owner_once
  on public.support_contacts (owner_id) where owner_id is not null;

-- الستة بس: المؤسس ونائب المؤسس والمبرمج ونائب المبرمج والإمبراطور ونائب الإمبراطور.
-- president هو الاسم القديم لمقعد المبرمج وبيشتغل بمستواه.
create or replace function public.can_own_support_card() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles ur join roles r on r.id = ur.role_id
    where ur.user_id = auth.uid()
      and r.key in ('kingdom_founder', 'vice_kingdom_founder', 'founder',
                    'vice_founder', 'emperor', 'vice_emperor', 'president')
  );
$$;
revoke execute on function public.can_own_support_card() from public, anon;
grant execute on function public.can_own_support_card() to authenticated;

-- صاحب البطاقة بس يضيف ويعدّل ويمسح بطاقته، والقراءة للكل زي ما هي.
-- سياسة support_write القديمة (settings.manage) تفضل لإدارة البطاقات الجاهزة.
drop policy if exists support_own_insert on public.support_contacts;
create policy support_own_insert on public.support_contacts
  for insert to authenticated
  with check (owner_id = auth.uid() and can_own_support_card());

drop policy if exists support_own_update on public.support_contacts;
create policy support_own_update on public.support_contacts
  for update to authenticated
  using (owner_id = auth.uid() and can_own_support_card())
  with check (owner_id = auth.uid() and can_own_support_card());

drop policy if exists support_own_delete on public.support_contacts;
create policy support_own_delete on public.support_contacts
  for delete to authenticated
  using (owner_id = auth.uid() and can_own_support_card());

-- البطاقات البايظة تتمسح، وبطاقة الإمبراطور برقمه تفضل زي ما هي.
delete from public.support_contacts
where value in ('@Y_M58', '@Y_M52', '@selenophile__dodo');

-- بطاقة المبرمج.
insert into public.support_contacts (key, label_ar, label_en, kind, value, url, sort_order, note_ar, note_en)
values ('programmer', 'المبرمج — شارلوك', 'Programmer — Sherlock', 'username', '@rfa3i', null, 1, 'الاقتراحات', 'Suggestions')
on conflict (key) do update
  set label_ar = excluded.label_ar, label_en = excluded.label_en,
      kind = excluded.kind, value = excluded.value,
      note_ar = excluded.note_ar, note_en = excluded.note_en;
