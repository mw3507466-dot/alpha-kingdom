# Alpha Kingdom — مملكة ألفا

A bilingual (Arabic RTL / English LTR) community-management platform: React + TypeScript + Vite + Tailwind on the front end, Supabase (Postgres, Auth, Storage, RLS) as the backend, deployed to GitHub Pages.

See [CHANGELOG.md](CHANGELOG.md) for recent changes.

## Simple setup (about 15 minutes)

### 1. Put the code on GitHub

1. Create a new empty repository on GitHub (e.g. `alpha-kingdom`).
2. Unzip this project and upload everything to the repository's `main` branch (GitHub web: **Add file → Upload files**; make sure the `.github` folder is included — if your file manager hides dot-folders, use Git instead).

### 2. Set up the database (Supabase)

Easiest method, no tools to install:

1. Open your Supabase project → **SQL Editor**.
2. New database: run every file in `supabase/migrations/` **in filename order**. Existing database: run only the files you have not run yet, in order (latest: `…0071_leadership_has_contact.sql`). Paste each file and press **Run**.
3. Run `supabase/seed.sql` (branches + sample Help Center articles).

Alternative with the Supabase CLI: `supabase login`, `supabase link --project-ref <project-id>`, `supabase db push`, then run `seed.sql` in the SQL editor.

### 3. Configure authentication URLs (Supabase dashboard → Authentication → URL Configuration)

- **Site URL:** `https://<your-github-username>.github.io/<repo-name>/`
- **Redirect URLs:** add the same URL with `/**` at the end.
- Under **Authentication → Providers → Email**, turn "Confirm email" **off** (members may join without an email, and those accounts can never confirm) and set a minimum password length of 8.

### 4. Enable GitHub Pages

Repository → **Settings → Pages → Build and deployment → Source: GitHub Actions**. Then push to `main` (or run the workflow manually from the **Actions** tab). The workflow runs format check, lint, type check, locale check, tests and build, and deploys only if all pass.

> The workflow already contains your project URL and publishable key as defaults. They are public by design. To use different values, add repository **Variables** (not secrets) named `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` under Settings → Secrets and variables → Actions → Variables.

> If you publish on a custom domain or a `<username>.github.io` root site (no `/<repo-name>/` path), set `VITE_BASE` to `/` in the workflow and change `segmentCount` to `0` in `public/404.html`.

### 5. Create the Founder (one time)

1. Open the deployed site and register your own account; verify your email.
2. In Supabase **SQL Editor**, run: `select public.bootstrap_founder('your-email@example.com');`
   This works only while no Founder exists, can't be called from the website, and sets no password anywhere.
3. Log in again. You will now see **Administration**.

### President password

Run migration 0042, then set a new password once in the SQL editor:

```sql
select public.set_president_password('put-a-long-new-password-here');
```

An account that registers or signs in with that same password becomes president. It cannot be removed from the site; remove one with:

```sql
delete from public.user_roles where user_id = (select id from public.profiles where username = 'NAME')
  and role_id = (select id from public.roles where key = 'president');
delete from public.guild_positions where position_key = 'programmer'
  and user_id = (select id from public.profiles where username = 'NAME');
```

Check who already holds a top role and remove strangers:

```sql
select p.username, r.key from public.user_roles ur
join public.profiles p on p.id = ur.user_id
join public.roles r on r.id = ur.role_id;
```

### Local development

```bash
cp .env.example .env.local   # fill in your values; never commit this file
npm install
npm run dev
npm test
npm run build
```

## Security notes

- Only the **publishable** key is used in the browser. Never put a Secret/Service-Role key in this project.
- Every table has Row Level Security; sensitive operations (transfers, ranks, bans, roles) run as server-side database functions that re-check permissions using the authenticated user.
- Contacts shown in Support are editable data. WhatsApp is never integrated; users start every conversation themselves.

See `SECURITY.md`, `ARCHITECTURE.md`, `DATABASE.md`, `DEPLOYMENT.md`, `ADMIN_GUIDE.md`.
