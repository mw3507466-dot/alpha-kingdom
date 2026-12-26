-- The top seat is shown as «مبرمج» / Programmer on the site.
update public.roles set name_ar = 'مبرمج', name_en = 'Programmer' where key in ('founder', 'president');
update public.roles set name_ar = 'نائب المبرمج', name_en = 'Vice Programmer' where key = 'vice_founder';
update public.rank_definitions set name_ar = 'مبرمج', name_en = 'Programmer' where level = 10;
