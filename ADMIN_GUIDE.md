# Administration guide

- Create the Founder with `select public.bootstrap_founder('email')` in the SQL editor (once).
- Grant roles (until a UI exists): as an authorized admin in SQL, `select public.grant_role('<user-uuid>', 'vice_emperor');` runs with your session only through the API; from the SQL editor use `insert into user_roles` as the postgres owner.
- Roles and permissions are rows in `roles`, `permissions`, `role_permissions` and can be adjusted.
- Edit contacts in the `support_contacts` table (admin UI pending). Contacts with a verified URL show an "Open WhatsApp chat" button; others show copyable text only.
- The website cannot read or control WhatsApp groups; bans apply to website access only.
