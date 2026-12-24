# Database
Migrations in `supabase/migrations` run in order: schema → functions → RLS → storage → reference data.

Tables: guilds, rank_definitions, profiles, guild_leaders (one active Admiral per guild via partial unique index), roles, permissions, role_permissions, user_roles, wallets, transactions, transaction_idempotency, rank_requests, rank_history, announcements, notifications, reports, bans, administration_audit_logs, help_categories, help_articles, help_feedback, help_search_logs, support_contacts, system_settings. Not yet created: tasks, events, achievements, rewards, nickname/guild-transfer requests, notification preferences, report attachments.

## Pre-launch RLS test checklist (not yet executed)
With two ordinary accounts A and B plus an admin: A cannot update B's profile; A cannot read B's wallet or transactions; A cannot `update profiles set rank_id=…`; A cannot select from `reports`; A cannot call `admin_adjust_balance`; two concurrent `transfer_funds` with the same key create one transaction; transfers beyond balance fail; admin cannot ban Founder; admin cannot grant a role at or above its own level.
