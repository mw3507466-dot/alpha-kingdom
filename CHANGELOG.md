# Changelog

## 0.8.3

- The top seat now shows as «مبرمج» (Programmer) everywhere on the site instead of founder/president, and the admin audit section is titled «سجل الأدمن» (Admin log). Permissions are unchanged: the programmer keeps every permission, including adjusting points, granting roles, and viewing the admin log, and those actions keep writing audit entries.

## 0.8.2

- Full review pass: every page, button and game checked in the mode members actually use before the database is set up, and the dead ends fixed instead of left blank.
- Admin panel works on the device: warn, mute, ban, kick, unban, make/remove admin, add/take points, titles, salaries and paying them, kick and rank request review, report status, contacts, archive, audit log and sanctions all save locally with validation, confirmations and a busy state. Branch admins only manage their own branch; the top seat cannot be handed out by anyone but the president.
- News, notifications, help, rules, support contacts and leadership now have on-device content instead of empty pages. Wallet transfers work between members registered on the device with a visible history. Password change works on the device. Avatar photos save on the device.
- Games: one balance everywhere (casino, skill games, daily streak, halving, shop, rewards and wallet can no longer erase each other's results), blackjack bet is taken at deal and other games lock during a hand, dice show the face they pay, slots roll properly every spin, memory restart and penalty tab-switch can no longer pay an abandoned run, skill day follows Cairo time, free refill once a day.
- Navigation wraps on phones so every page is reachable, member links work with decorated names, long names wrap instead of clipping, and a leftover session from the old database no longer disables the on-device account.

## 0.8.1

- Admin panel lists work before the database is set up: the branch select lists the six sections with their flags, the administrative-positions select lists the seats, and the rank select lists the ladder, instead of showing only the placeholder. Adding or removing a branch admin, granting or revoking a position, assigning a rank and moving a member to another branch now save on the device and show in the member lists, with member-name suggestions from the accounts registered here. Database rows still win once connected.
- Admin stat cards count the members on this device instead of sitting on "…" while the database is missing.
- Games fit the phone for real: skill stages center inside their card capped by the card width (no spill off the left edge in Arabic layout), score badges wrap in a grid, and the goal, keeper and ball stay inside the screen at small widths.

## 0.8.0

- Daily login streak on Cairo days: 10/15/20/25/30/40/75 points over a 7-day cycle that repeats while the streak grows, claimed from the dashboard and home banner. A missed day restarts the streak, unless a shield covers it; every seventh day earns a shield, up to two held.
- Weekly halving, softened: every Monday only the balance above 1000 points is halved, once per week on the first visit, with a countdown and an old-to-new notice. Balances up to 1000 are never touched.
- Wheel of luck odds are now weighted and shown on the wheel: x0 72%, x2 14%, x3 7%, x5 4%, x10 3%, with arcs drawn at exactly those sizes.
- Casino floor look across the site and games: deep green felt, burgundy surfaces, warm amber light over the tables, dim ambient room, neon pink/cyan/purple accents. Flashing is saved for wins.
- Win effects scale with the payout in every game: small, medium, big and jackpot tiers with growing coin showers, glow, stage flash and phone vibration; losses fade quietly. Reduced-motion settings turn the flashing and shaking off.

## 0.7.3

- Registration and login work before the kingdom database is set up: accounts are kept on the device with salted hashed passwords, the chosen branch is saved, and wrong passwords are refused. A connected database is still preferred.
- Member numbers are real everywhere: total registered on the home page, branch counts, member lists and the dashboard count on-device members alongside database members.
- Dashboard, wallet, profile, members and settings no longer blank out when the database tables are missing.

## 0.7.2

- Branches open for logged-in members only; guests are sent to login and returned to the branch afterwards.
- Login and register buttons disappear once logged in, leaving logout.

## 0.7.1

- Games page fits phone screens: no clipped text, badges or stages on small widths.

## 0.7.0

- Skill games next to the casino: penalty kicks, target hunt, memory cards, reaction and dodge the rocks, all animated in black and gold.
- Skill rewards follow performance, with five rewarded tries per game a day and a 300 point daily cap, best scores, local leaderboard and result history.
- Migration `20260101000015_skill_games.sql` settles skill rewards into the wallet with the same daily limits.

## 0.6.1

- Casino games in animated 3D: flipping cards, rolling dice, spinning wheel and slots.

## 0.6.0

- Full rank structure inside every branch, president appoints holders.
- Deeper black and gold look with 3D cards.

## 0.5.0

- One hierarchy everywhere: Founder, Vice Founder, Emperor, Vice Emperor, Guild Admiral. Permissions follow the seat in the UI and the database; "president" stays as the old name for the top seat.
- Kingdom assistant page answering from kingdom data (branches, ranks, games, rules, WhatsApp links).
- Tasks (daily/weekly), achievements with point/title rewards, kingdom events, and a shop for titles and name decorations.
- Admin: contacts editor, branch WhatsApp join links, unified sanctions/warnings log, move members between branches, archive branches.
- Signup: honeypot, 30s repeat limit, debounced username check. President claim is attempt-limited in the database and the remembered flag expires after a week.
- Migration `20260101000013_hierarchy_and_rewards.sql`.

## 0.4.0

- New look: black and gold everywhere, auth backdrop included.
- Email is optional at signup. Name + password is enough, and login takes the name (a real email still works).
- Casino page: blackjack, dice, guess the number, slots and wheel of luck, virtual points only, with bet chips and a results history. Rounds settle into the wallet when the database is ready and keep playing locally until then.
- Emperor (level 9) and Founder (level 10) crowns with perks on the ranks page; founder salary x3, emperor x2.
- Members, news, leadership, rules and games are open to everyone.
- Migration `20260101000012_games_and_crowns.sql`: game results, `settle_game`, crown ranks and salary multipliers.

## 0.3.5

- Branch cards open the branch page now, with the member list (name, title, rank, avatar, president/admin badges), sorted president → admins → most points, plus a search box.
- Branch numbers everywhere: members, active (seen in the last 7 days), admins, points and place by points. Empty database shows the six branches with zeros instead of an error.
- Migration `20260101000011_guild_numbers.sql`: `profiles.last_seen`, `touch_last_seen` after login, richer `guild_stats`.

## 0.3.4

- Usernames can keep their group decorations (『 ♛ 』, emoji, flags), 2–40 characters.
- Migration `20260101000010_username_decorations.sql` does the same in the database.

## 0.3.3

- Usernames can be real names: Arabic or English letters, numbers, spaces, dots, dashes, underscores, 2–32 characters.
- Migration `20260101000009_username_format.sql` applies the same rule in the database.

## 0.3.2

- The register branch list always shows the six official branches, even when the guilds table is empty, and signup no longer stops on a missing branch. The chosen branch is saved with the account.
- Migration `20260101000008_register_guild_choice.sql` keeps the choice on the profile, links members when the branch is created, and seeds the six branches.

## 0.3.1

- Official branches ZERO, KING, FIRE, ECLIPSE, STELLAR and NOVA show everywhere as 『 A.L.F. ♛ ZERO 』 with the Egypt and Morocco flags.
- `seed.sql` upserts the six branches, so re-running it is safe.

## 0.3.0

- Login/register got a proper look: animated anime-fight backdrop (canvas, light on phones) and a glass card. Home hero uses the same backdrop.
- President role: registering or logging in with the president password makes the account a president (only a hash is stored; several presidents can exist). Presidents appoint admins, set ranks, kick, add/take points, set titles and salaries, and pay salaries.
- Admin role: warnings, mute/temp ban, kick requests that go to the president for approval, and publishing news.
- Branches can have several admins; guild pages list them.
- Member titles and weekly salaries (profile, dashboard, wallet history, notifications).
- Migration `20260101000007_president_admin.sql` — run it on the database for the new tables/RPCs.

## 0.2.2

- Guild directory: member counts load when the session arrives after the page mounts.
- Login and password recovery show network errors instead of leaving the form stuck.
- Auth: a failed `getSession()` no longer hangs the loading screen; the profile is kept even if the roles query fails.
- Member/news search handles multi-word terms and special characters.
- Register shows an error if the guild list fails to load.
- `seed.sql` can be re-run without duplicating the sample articles.

## 0.2.1

- Fixed the row typing around `unwrap()` in `src/lib/supabase.ts` and added `tests/unit/unwrap.test.ts`.

## 0.2.0

- Help Center search logging actually runs now (the query was never awaited).
- Route guard waits for the profile, so Settings can't save an empty biography over the real one.
- Database function privileges tightened in migration 0006: only the intended RPCs are callable.
- Added guild admiral assignment/removal, role grant/revoke UI, Reports, Leadership and Rules pages, and an unread-notification badge.
- Added `npm run check:static` to CI.

## 0.1.0

- First version: schema, RLS, storage, reference data (6 guilds, 8 ranks, roles/permissions), registration trigger, wallet transfers, rank requests, news, reports, help center, and the Arabic/English frontend.
