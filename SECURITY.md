# Security

- Browser uses only the Supabase publishable key; access control is enforced by Row Level Security and `security definer` functions that check `auth.uid()` and permissions.
- Clients have no direct INSERT/UPDATE/DELETE on most tables (revoked in `…0003_rls.sql`). Members can update only `bio`, `avatar_url`, `language`, `theme` on their own profile (column-level grants), and `is_read` on their notifications.
- Rank, balance, roles, bans, guild and nickname changes occur only through RPCs.
- Founder is protected from demotion, banning and role revocation; role grants require strictly higher authority than the target role; no self-modification.
- Transfers use advisory locks, row locks, integer amounts, non-negative-balance constraints and idempotency keys.
- Reports are unreadable by members (no SELECT policy); evidence bucket is private.
- Known gaps: rate limiting relies on Supabase Auth's built-in limits (configure them in the dashboard); `is_username_available` is anonymous and could be probed; no CAPTCHA; RLS has not yet been tested with multiple live accounts. Run the checklist in `DATABASE.md` before going live.
