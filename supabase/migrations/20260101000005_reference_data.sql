-- Reference data (idempotent). Descriptions are neutral placeholders; edit them in the admin UI.
insert into public.guilds (slug, name, description_ar, description_en) values
  ('zero','ZERO','مملكة العظمة — أحد أقسام A.L.F. الرسمية.','Kingdom of Greatness — an official A.L.F. guild.'),
  ('king','KING','مملكة العظمة — أحد أقسام A.L.F. الرسمية.','Kingdom of Greatness — an official A.L.F. guild.'),
  ('fire','FIRE','مملكة العظمة — أحد أقسام A.L.F. الرسمية.','Kingdom of Greatness — an official A.L.F. guild.'),
  ('eclipse','ECLIPSE','مملكة العظمة — أحد أقسام A.L.F. الرسمية.','Kingdom of Greatness — an official A.L.F. guild.'),
  ('stellar','STELLAR','مملكة العظمة — أحد أقسام A.L.F. الرسمية.','Kingdom of Greatness — an official A.L.F. guild.'),
  ('nova','NOVA','مملكة العظمة — أحد أقسام A.L.F. الرسمية.','Kingdom of Greatness — an official A.L.F. guild.')
on conflict (slug) do nothing;

insert into public.rank_definitions (level, name_en, name_ar) values
  (1,'Trainee Moderator','مشرف متدرب'),(2,'Flag Bearer','حامل راية'),(3,'Banner Bearer','حامل بيرق'),
  (4,'Lieutenant','ملازم'),(5,'Shichibukai','تشيبوكاي'),(6,'Commodore','عميد'),
  (7,'Vice Admiral','نائب أدميرال'),(8,'Admiral','أدميرال')
on conflict (level) do nothing;

insert into public.permissions (key) values
  ('members.view'),('members.edit'),('members.ban'),('members.unban'),('guilds.create'),('guilds.edit'),
  ('guilds.manage_members'),('ranks.assign'),('ranks.approve_requests'),('reports.view'),('reports.manage'),
  ('wallets.view'),('wallets.adjust'),('transactions.review'),('announcements.publish'),('tasks.manage'),
  ('events.manage'),('achievements.grant'),('help.manage'),('settings.manage'),('audit.view')
on conflict (key) do nothing;

insert into public.roles (key, name_en, name_ar, level, is_system) values
  ('founder','Founder','المؤسس',0,true),
  ('vice_founder','Vice Founder','نائب المؤسس',1,true),
  ('emperor','Emperor','الإمبراطور',2,true),
  ('vice_emperor','Vice Emperor','نائب الإمبراطور',3,true)
on conflict (key) do nothing;

-- Initial defaults; adjustable later. Founder and Vice Founder: all. Emperor: all except settings.manage.
-- Vice Emperor: day-to-day moderation and content permissions.
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key from public.roles r cross join public.permissions p
where r.key in ('founder','vice_founder') or (r.key = 'emperor' and p.key <> 'settings.manage')
   or (r.key = 'vice_emperor' and p.key in ('members.view','members.edit','ranks.assign','ranks.approve_requests',
      'reports.view','reports.manage','announcements.publish','tasks.manage','events.manage','achievements.grant',
      'guilds.manage_members','help.manage'))
on conflict do nothing;

insert into public.help_categories (slug, name_ar, name_en, sort_order) values
  ('account','الحساب والتسجيل','Account and Registration',1),
  ('profile','الملف الشخصي واللقب','Profile and Nickname',2),
  ('guilds','الأقسام والعضوية','Guilds and Membership',3),
  ('ranks','الرتب والترقيات','Ranks and Promotions',4),
  ('reports','البلاغات والشكاوى','Reports and Complaints',5),
  ('rules','القواعد والإشراف','Rules and Moderation',6),
  ('currency','العملة الافتراضية والتحويلات','Virtual Currency and Transfers',7),
  ('tasks-events','المهام والفعاليات','Tasks and Events',8),
  ('achievements','الإنجازات والمكافآت','Achievements and Rewards',9),
  ('notifications','الإشعارات','Notifications',10),
  ('technical','المشكلات التقنية','Technical Problems',11),
  ('security','الموقع والأمان','Website and Security',12)
on conflict (slug) do nothing;

insert into public.support_contacts (key, label_ar, label_en, kind, value, url, sort_order) values
  ('support','الدعم الفني','Technical Support','username','@Y_M58',null,1),
  ('founder','المؤسس — Goku','Founder — Goku','username','@Y_M52',null,2),
  ('emperor','الإمبراطور — Saitama','Emperor — Saitama','phone','+963998007305','https://wa.me/963998007305',3),
  ('vice_emperor','نائب الإمبراطور — Toka','Vice Emperor — Toka','username','@selenophile__dodo',null,4)
on conflict (key) do nothing;

insert into public.system_settings (key, value) values
  ('moderation_policy', '{"warnings_for_temp_ban":3,"warnings_for_permanent_ban":6,"temp_bans_for_permanent":2,"warning_expiry_days":3,"temp_ban_hours":24}')
on conflict (key) do nothing;
