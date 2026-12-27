-- قسم المبرمجين قسم سابع، وشيل رتبتي المبرمج ونائب المبرمج خالص.
-- الصلاحيات زي ما هي: founder/president يظهروا «الرئيس» وvice_founder «نائب الرئيس».
insert into public.guilds (slug, name, description_ar, description_en)
values ('programmers', 'قسم المبرمجين', 'قسم المبرمجين — أحد أقسام A.L.F. الرسمية.', 'Programmers section — an official A.L.F. guild.')
on conflict (slug) do update set name = excluded.name,
  description_ar = excluded.description_ar, description_en = excluded.description_en,
  is_archived = false;
update public.roles set name_ar = 'الرئيس', name_en = 'President' where key in ('founder', 'president');
update public.roles set name_ar = 'نائب الرئيس', name_en = 'Vice President' where key = 'vice_founder';
update public.rank_definitions set name_ar = 'الرئيس', name_en = 'President' where level = 10;
delete from public.guild_positions where position_key in ('programmer', 'vice_programmer');
