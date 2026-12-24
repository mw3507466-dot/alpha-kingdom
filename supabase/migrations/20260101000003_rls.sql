-- Alpha Kingdom: Row Level Security (every table has RLS enabled; no unrestricted policies on sensitive data)
do $$ declare t text; begin
  foreach t in array array['guilds','rank_definitions','profiles','guild_leaders','roles','permissions','role_permissions',
    'user_roles','wallets','transactions','transaction_idempotency','rank_requests','rank_history','announcements',
    'notifications','reports','bans','administration_audit_logs','help_categories','help_articles','help_feedback',
    'help_search_logs','support_contacts','system_settings']
  loop execute format('alter table public.%I enable row level security', t); end loop;
end $$;

-- Default: clients get no direct write access. Only the grants below apply.
revoke insert, update, delete on all tables in schema public from anon, authenticated;
revoke all on public.transaction_idempotency from anon, authenticated;
grant select on public.guilds, public.rank_definitions, public.help_categories, public.help_articles,
  public.support_contacts to anon;
grant select on all tables in schema public to authenticated;
revoke select on public.transaction_idempotency from authenticated;
grant insert on public.help_search_logs to anon, authenticated;
grant insert on public.help_feedback to authenticated;

-- Reference data
create policy guilds_read on public.guilds for select to anon, authenticated using (not is_archived or has_permission('guilds.edit'));
create policy ranks_read on public.rank_definitions for select to anon, authenticated using (true);
create policy roles_read on public.roles for select to authenticated using (true);
create policy perms_read on public.permissions for select to authenticated using (true);
create policy role_perms_read on public.role_permissions for select to authenticated using (true);
create policy support_read on public.support_contacts for select to anon, authenticated using (true);
create policy settings_read on public.system_settings for select to authenticated using (true);

-- Guild administration (direct writes limited to permitted administrators)
grant insert, update on public.guilds to authenticated;
create policy guilds_insert on public.guilds for insert to authenticated with check (has_permission('guilds.create'));
create policy guilds_update on public.guilds for update to authenticated using (has_permission('guilds.edit')) with check (has_permission('guilds.edit'));
grant insert, update, delete on public.support_contacts to authenticated;
create policy support_write on public.support_contacts for all to authenticated using (has_permission('settings.manage')) with check (has_permission('settings.manage'));
grant insert, update on public.system_settings to authenticated;
create policy settings_write on public.system_settings for all to authenticated using (has_permission('settings.manage')) with check (has_permission('settings.manage'));

-- Profiles: visible to authenticated members only; members edit a fixed set of own columns.
-- email is never stored in profiles.
create policy profiles_read on public.profiles for select to authenticated using (true);
grant update (bio, avatar_url, language, theme) on public.profiles to authenticated;
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy leaders_read on public.guild_leaders for select to authenticated using (true);
create policy user_roles_read on public.user_roles for select to authenticated using (user_id = auth.uid() or has_permission('members.view'));

-- Economy
create policy wallets_read on public.wallets for select to authenticated using (user_id = auth.uid() or has_permission('wallets.view'));
create policy tx_read on public.transactions for select to authenticated
  using (from_user = auth.uid() or to_user = auth.uid() or has_permission('transactions.review'));

-- Ranks
create policy rank_requests_read on public.rank_requests for select to authenticated
  using (user_id = auth.uid() or has_permission('ranks.approve_requests')
         or is_guild_admiral((select guild_id from public.profiles p where p.id = rank_requests.user_id)));
create policy rank_history_read on public.rank_history for select to authenticated
  using (user_id = auth.uid() or has_permission('ranks.assign') or has_permission('members.view'));

-- Announcements
grant insert, update, delete on public.announcements to authenticated;
create policy ann_read on public.announcements for select to authenticated using (status = 'published' or has_permission('announcements.publish'));
create policy ann_insert on public.announcements for insert to authenticated with check (has_permission('announcements.publish') and author_id = auth.uid());
create policy ann_update on public.announcements for update to authenticated using (has_permission('announcements.publish')) with check (has_permission('announcements.publish'));
create policy ann_delete on public.announcements for delete to authenticated using (has_permission('announcements.publish'));

-- Notifications: own rows only; members may only change is_read.
grant update (is_read) on public.notifications to authenticated;
create policy notif_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notif_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Reports: private. Members submit via submit_report(); only authorized administrators can read.
create policy reports_admin_read on public.reports for select to authenticated using (has_permission('reports.view'));

-- Moderation & audit
create policy bans_read on public.bans for select to authenticated using (user_id = auth.uid() or has_permission('members.view'));
create policy audit_read on public.administration_audit_logs for select to authenticated using (has_permission('audit.view'));

-- Help center
create policy help_cat_read on public.help_categories for select to anon, authenticated using (is_published or has_permission('help.manage'));
create policy help_art_read on public.help_articles for select to anon, authenticated using (is_published or has_permission('help.manage'));
grant insert, update, delete on public.help_categories, public.help_articles to authenticated;
create policy help_cat_write on public.help_categories for all to authenticated using (has_permission('help.manage')) with check (has_permission('help.manage'));
create policy help_art_write on public.help_articles for all to authenticated using (has_permission('help.manage')) with check (has_permission('help.manage'));
create policy help_fb_insert on public.help_feedback for insert to authenticated with check (user_id = auth.uid());
create policy help_fb_read on public.help_feedback for select to authenticated using (has_permission('help.manage'));
create policy help_log_insert on public.help_search_logs for insert to anon, authenticated with check (true);
create policy help_log_read on public.help_search_logs for select to authenticated using (has_permission('help.manage'));
