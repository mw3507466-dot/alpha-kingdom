-- Alpha Kingdom: core schema
create extension if not exists pgcrypto;

create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create table public.guilds (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null unique,
  description_ar text not null default '',
  description_en text not null default '',
  logo_url text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.rank_definitions (
  id uuid primary key default gen_random_uuid(),
  level smallint not null unique check (level between 1 and 8),
  name_en text not null,
  name_ar text not null
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,24}$'),
  anime_nickname text not null check (char_length(anime_nickname) between 1 and 40),
  bio text not null default '' check (char_length(bio) <= 500),
  avatar_url text,
  guild_id uuid references public.guilds(id),
  rank_id uuid references public.rank_definitions(id),
  language text not null default 'ar' check (language in ('ar','en')),
  theme text not null default 'dark' check (theme in ('dark','light')),
  status text not null default 'active' check (status in ('active','suspended','banned')),
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_username_lower_uq on public.profiles (lower(username));
create index profiles_guild_idx on public.profiles (guild_id);
create index profiles_rank_idx on public.profiles (rank_id);
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

create table public.guild_leaders (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  is_active boolean not null default true,
  assigned_at timestamptz not null default now(),
  ended_at timestamptz
);
-- Exactly one active Admiral per guild, enforced by the database.
create unique index guild_leaders_one_active_uq on public.guild_leaders (guild_id) where is_active;

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name_en text not null,
  name_ar text not null,
  level smallint not null check (level >= 0), -- lower = more authority; 0 = Founder
  is_system boolean not null default false
);
create table public.permissions (
  key text primary key,
  description text not null default ''
);
create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key (role_id, permission_key)
);
create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  granted_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (user_id, role_id)
);

create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  from_user uuid references public.profiles(id),
  to_user uuid references public.profiles(id),
  amount bigint not null check (amount > 0),
  kind text not null check (kind in ('transfer','reward','adjustment')),
  note text check (note is null or char_length(note) <= 200),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (from_user is not null or to_user is not null)
);
create index transactions_from_idx on public.transactions (from_user, created_at desc);
create index transactions_to_idx on public.transactions (to_user, created_at desc);
create table public.transaction_idempotency (
  user_id uuid not null references public.profiles(id) on delete cascade,
  key text not null,
  transaction_id uuid not null references public.transactions(id),
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);

create table public.rank_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  requested_rank_id uuid not null references public.rank_definitions(id),
  reason text not null check (char_length(reason) between 5 and 500),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references public.profiles(id),
  review_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create unique index rank_requests_one_pending_uq on public.rank_requests (user_id) where status = 'pending';
create table public.rank_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  from_rank_id uuid references public.rank_definitions(id),
  to_rank_id uuid not null references public.rank_definitions(id),
  changed_by uuid references public.profiles(id),
  note text,
  created_at timestamptz not null default now()
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id),
  guild_id uuid references public.guilds(id), -- null = kingdom-wide
  title text not null check (char_length(title) between 1 and 160),
  body text not null check (char_length(body) between 1 and 5000),
  is_pinned boolean not null default false,
  status text not null default 'published' check (status in ('published','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index announcements_feed_idx on public.announcements (status, is_pinned desc, created_at desc);
create trigger announcements_updated before update on public.announcements for each row execute function public.set_updated_at();

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,            -- translation key suffix, e.g. 'transfer_received'
  params jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id),
  reported_user_id uuid references public.profiles(id),
  category text not null check (category in ('harassment','spam','cheating','rules','other')),
  description text not null check (char_length(description) between 10 and 2000),
  status text not null default 'new' check (status in ('new','under_review','accepted','rejected','closed')),
  assigned_to uuid references public.profiles(id),
  resolution_notes text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index reports_status_idx on public.reports (status, created_at desc);

create table public.bans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('mute','temporary','permanent')),
  reason text not null check (char_length(reason) between 3 and 500),
  issued_by uuid not null references public.profiles(id),
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  lifted_at timestamptz,
  lifted_by uuid references public.profiles(id),
  check ((kind = 'permanent' and expires_at is null) or (kind <> 'permanent' and expires_at is not null))
);
create index bans_user_idx on public.bans (user_id);

create table public.administration_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_created_idx on public.administration_audit_logs (created_at desc);

create table public.help_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_ar text not null,
  name_en text not null,
  sort_order int not null default 0,
  is_published boolean not null default true
);
create table public.help_articles (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.help_categories(id) on delete cascade,
  question_ar text not null,
  question_en text not null,
  answer_ar text not null,
  answer_en text not null,
  keywords text not null default '', -- aliases / spelling variants, space separated, any language
  is_published boolean not null default false,
  is_popular boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger help_articles_updated before update on public.help_articles for each row execute function public.set_updated_at();
create table public.help_feedback (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.help_articles(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  helpful boolean not null,
  created_at timestamptz not null default now()
);
create table public.help_search_logs (
  id uuid primary key default gen_random_uuid(),
  query text not null check (char_length(query) <= 200),
  language text not null default 'ar',
  results_count int not null default 0,
  created_at timestamptz not null default now()
);

create table public.support_contacts (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  label_ar text not null,
  label_en text not null,
  kind text not null check (kind in ('username','phone')),
  value text not null,
  url text, -- only set when a verified contact URL exists
  sort_order int not null default 0
);
create table public.system_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);
