# Architecture

- `src/app` router and guards; `src/layouts` shell; `src/pages` route components; `src/features/auth` session/profile/permission context; `src/lib` Supabase client, i18n, formatting, error mapping; `src/locales/{ar,en}/common.json` translations; `src/utils/text.ts` Arabic normalization.
- Frontend permission checks only hide UI. Authorization is in Postgres.
- Data access: PostgREST for reads under RLS; RPC for sensitive writes.
- Routing: BrowserRouter with `basename=BASE_URL` plus `public/404.html` redirect trick for GitHub Pages.
- Notifications store a `type` + `params`, so they are translated at display time in the reader's language.
