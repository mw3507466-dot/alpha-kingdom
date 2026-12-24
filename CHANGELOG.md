# Changelog

## 0.3.5

- Branches can be opened now: every branch card (home and directory) links to its page with the member list — name, title, rank, avatar, president/admin badges — sorted president, then admins, then most points, with a small search box.
- Branch numbers everywhere: total members, active members (seen in the last 7 days), admins, points and the branch place by points, plus kingdom totals on the directory. Empty database shows the six branches with zeros and a friendly empty state instead of an error.
- New migration `20260101000011_guild_numbers.sql`: `profiles.last_seen`, a `touch_last_seen` call after login, and a richer `guild_stats` view.

## 0.3.4

- Register: usernames can keep their group decorations now — symbols like 『 ♛ 』, emoji and flags are accepted, 2-40 characters. Only empty names and control characters are refused.
- New migration `20260101000010_username_decorations.sql` applies the same rule in the database.

## 0.3.3

- Register: usernames can be real names now — Arabic or English letters, numbers, spaces, dots, dashes and underscores, 2-32 characters. Empty or symbol-only names are still refused, and extra spaces are trimmed.
- New migration `20260101000009_username_format.sql` applies the same rule in the database (profile check + signup trigger).

## 0.3.2

- Register: the branch list always shows the six official branches, even when the guilds table is empty or the query fails, and signup no longer stops on a missing branch or an unavailable username check. The chosen branch slug is saved with the account and shown on the dashboard/profile.
- New migration `20260101000008_register_guild_choice.sql`: keeps the chosen branch on the profile (`pending_guild_slug`) when it does not exist yet, links members automatically when the branch is created, and seeds the six official branches.

## 0.3.1

- Official branches ZERO, KING, FIRE, ECLIPSE, STELLAR and NOVA are shown everywhere as 『 A.L.F. ♛ ZERO 』 with the Egypt and Morocco flags and the «مملكة العظمة» description (home, branch directory and page, register, members, profile, dashboard, admin).
- `seed.sql` now upserts the six branches, so re-running it on an existing database adds/refreshes them without duplicates; the site also shows them as fallback cards until the seed runs.

## 0.3.0

- Login and register got a proper look: animated anime-fight backdrop (canvas, light on phones), glass card, branch/admin/rank/salary highlights. Home hero uses the same backdrop.
- President role: registering or logging in with the president password makes the account a president (only a hash is stored; several presidents can exist). Presidents appoint admins, set ranks, kick, add/take points, set titles and salaries, and pay salaries.
- Admin role: warnings, mute/temp ban, kick requests that go to the president for approval, and publishing news.
- Branches can have several admins; guild pages list them.
- Member titles and weekly salaries (profile, dashboard, wallet history, notifications).
- New migration `20260101000007_president_admin.sql` — run it on the Supabase database for the new tables/RPCs to work server-side.

## 0.2.2

- Guild directory: member counts now load when the session arrives after the page mounts (query key includes the user).
- Login and password recovery: network errors are shown instead of leaving the form stuck.
- Auth: a failed `getSession()` no longer leaves the app on the loading screen; the profile is kept even if the roles query fails.
- Member/news search: strip `*`, `_` and quotes from the term and quote the `or()` pattern, so multi-word searches parse correctly.
- Register: show an error if the guild list fails to load.
- `seed.sql` can be re-run without duplicating the sample articles.
- `package.json` version was still 0.1.0; bumped to match the changelog.

## 0.2.1 — Typecheck fix

- `unwrap()` in `src/lib/supabase.ts` now accepts `data: unknown` and narrows once to the caller's row type, instead of requiring the compiler-inferred relation shape to match. Row interfaces were re-verified against the migrations: many-to-one embeds are objects, `roles.role_permissions` is the only array. No `any`, `@ts-ignore` or disabled checks. Added `tests/unit/unwrap.test.ts`.
- Not executed here (no network): typecheck, lint, tests, build. Run them locally or via CI before pushing.

## 0.2.0 — Pre-launch audit (static review; see Verification)

### Launch-blocking bugs fixed

- CI: `actions/setup-node` had `cache: npm` but the repo has no lockfile, which fails the workflow immediately. Removed.
- Help Center: search logging never ran (supabase-js queries are lazy and were not awaited). Fixed, so unanswered searches are recorded.
- Auth: pages could render before the profile loaded, so Settings could save an empty biography over the real one. Route guard now waits for the profile, shows an error state if it fails to load, and shows a restricted screen for banned/suspended accounts.
- Database: function EXECUTE privileges defaulted to PUBLIC, exposing internal helpers (e.g. role lookups) to any client. Migration 0006 revokes all and grants only the intended RPCs.
- Help search SQL: unnest alias made explicit to avoid ambiguity.

### Missing workflows added

- Guild Admiral assignment/removal (`assign_guild_leader`, `remove_guild_leader`) with Admin UI. Requires `guilds.manage_members`; only an active member of that guild can be assigned.
- Role grant/revoke Admin UI (existing `grant_role`/`revoke_role`; requires `settings.manage`, strictly-higher-authority rule and Founder protection unchanged).
- Guild Admirals can now open the Admin area (own-guild rank requests only; RLS and the RPC enforce the scope).
- New pages: Reports (private submission via `submit_report`), Leadership (from `get_leadership()`, database-driven), Rules (reads the configurable moderation policy).
- Unread-notification badge refreshes on navigation.
- No roles, permissions or role-to-permission mappings were changed.

### New tooling

- `npm run check:static` (`scripts/verify-static.mjs`): verifies every frontend RPC call against SQL function names/parameters and grants, every table name, every PostgREST FK hint, every static translation key, and `$$` balance in SQL. Added to CI.
- Locales: 230 keys, Arabic/English parity.

## 0.1.0 — Foundation release

### Implemented (written, NOT yet executed — see "Verification")

- Database: schema, helper/security functions, RLS policies, storage buckets and policies, reference data (6 guilds, 8 ranks, 4 admin roles, 21 permissions, 12 help categories, 4 official contacts, moderation-policy setting), sample help articles.
- Server-side logic (Postgres functions): registration trigger, username availability, Founder bootstrap, atomic idempotent transfers, admin balance adjustment, rank requests/review/assignment, member edit, ban/unban (with Founder protection), role grant/revoke (anti-escalation), report submission/update, dashboard stats, Arabic-aware help search.
- Frontend pages: Home, Register, Login, Password recovery/reset, Dashboard, Guild directory + guild pages, Member directory, Member profile, Rank system + rank requests, News (publish/pin/archive/search), Wallet + transfers + history, Support, Help Center (search, categories, feedback, pagination), Notifications (in-app), Account settings (bio, language, theme, avatar), Administration dashboard (real stats, rank-request review, reports, audit log).
- Full Arabic + English locale files (188 keys, parity checked), RTL/LTR switching, saved language/theme preference.
- GitHub Actions workflow, GitHub Pages SPA fallback, unit tests, one Playwright smoke test.

### NOT implemented yet

Items from the specification that are missing: dedicated pages for Leadership, Rules, Guild-transfer and nickname-change requests, Reports submission UI, Transactions page (history is on Wallet), Achievements, Tasks, Events, Rankings, News archive page (search is on News), Browser (push) notifications, Notification preferences, Guild/Member/Rank/Economy/News/Help-Center administration pages (only the dashboard), System Settings and Audit Log pages (audit is a panel on the dashboard), username-based login, warning counters/auto-escalation and appeals, report evidence upload UI, Edge Functions, tables for tasks/events/achievements/rewards/transfer requests/nickname requests/notification preferences. Database RPCs exist for some of these (e.g. bans, report submission, role grants) but have no UI.

### Verification

Note: the CI workflow runs `prettier --write` before `format:check` for this first release because the code was written without Prettier available. Run `npm run format` locally and commit to make the check strict.

Executed in the build sandbox and passing: locale key-parity (230/230), `verify-static.mjs` (13 RPC calls, 24 tables, 223 translation keys, SQL `$$` balance; also confirmed it fails on injected errors), TypeScript syntax + unused-symbol scan of all source files (0 findings).
NOT executed (the sandbox had no network access, so dependencies could not be installed and no Postgres was available): `npm install`, TypeScript check, ESLint, Prettier, Vitest, Playwright, production build, SQL migrations against a real database, RLS tests. Expect to fix small compile or SQL errors on first run; the GitHub Actions workflow will surface them.
