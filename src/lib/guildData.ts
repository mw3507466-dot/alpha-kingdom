import { supabase } from './supabase';
import { guildOptions } from './guilds';
import { localAccounts, nameKey } from './localAccounts';
import { loadProgress } from './progress';
import { isBranchAdmin, localRankFor, localRolesFor, memberAdminFor } from './localAdmin';
import type { Guild, Rank } from '../types/models';

// Branch numbers + member lists. Members registered on this device are
// counted alongside whatever the database returns, so the numbers are real
// even before the kingdom database is set up.

export interface GuildMember {
  id: string;
  username: string;
  anime_nickname: string;
  title: string;
  avatar_url: string | null;
  guild_id: string | null;
  pending_guild_slug: string | null;
  last_seen: string | null;
  updated_at: string | null;
  rank_definitions: Rank | null;
  points: number;
  isPresident: boolean;
  isAdmin: boolean;
  isActive: boolean;
  isOnline: boolean;
}

export interface GuildStats {
  members: number;
  active: number;
  admins: number;
  points: number;
  place: number; // rank among branches by points, 0 when there are no points yet
}

export const emptyStats = (): GuildStats => ({
  members: 0,
  active: 0,
  admins: 0,
  points: 0,
  place: 0,
});

// Active = seen in the last 7 days (branch statistics).
const ACTIVE_MS = 7 * 24 * 60 * 60 * 1000;
export const isRecentlyActive = (iso: string | null | undefined) =>
  Boolean(iso) && Date.now() - new Date(iso as string).getTime() < ACTIVE_MS;

// Online now = heartbeat landed in the last 2.5 minutes. The app touches
// last_seen every minute while signed in, so this allows one missed beat.
const ONLINE_MS = 150 * 1000;
export const isOnlineNow = (iso: string | null | undefined) =>
  Boolean(iso) && Date.now() - new Date(iso as string).getTime() < ONLINE_MS;

interface ProfileRow {
  id: string;
  username: string;
  anime_nickname: string;
  title?: string;
  avatar_url: string | null;
  guild_id: string | null;
  pending_guild_slug?: string | null;
  last_seen?: string | null;
  updated_at?: string | null;
  status?: string;
  rank_definitions: Rank | null;
}

const PROFILE_COLS =
  'id, username, anime_nickname, title, avatar_url, guild_id, pending_guild_slug, last_seen, updated_at, status, rank_definitions(*)';
const PROFILE_COLS_BASIC =
  'id, username, anime_nickname, avatar_url, guild_id, updated_at, status, rank_definitions(*)';

async function fetchProfiles(): Promise<ProfileRow[]> {
  const full = await supabase.from('profiles').select(PROFILE_COLS).limit(1000);
  if (!full.error) return (full.data ?? []) as unknown as ProfileRow[];
  // Older database without the newer columns: read what exists.
  const basic = await supabase.from('profiles').select(PROFILE_COLS_BASIC).limit(1000);
  if (basic.error) return [];
  return (basic.data ?? []) as unknown as ProfileRow[];
}

export interface KingdomData {
  guilds: Guild[];
  membersBySlug: Map<string, GuildMember[]>;
  statsBySlug: Map<string, GuildStats>;
  totals: GuildStats;
  // Everyone registered, with or without a chosen branch.
  totalRegistered: number;
}

export async function fetchKingdom(): Promise<KingdomData> {
  const [guildRes, profiles, leadersRes, rolesRes, walletsRes, totalsRes] = await Promise.all([
    supabase.from('guilds').select('*').eq('is_archived', false).order('name'),
    fetchProfiles(),
    supabase.from('guild_leaders').select('guild_id, user_id').eq('is_active', true),
    supabase.from('user_roles').select('user_id, roles(key)'),
    supabase.from('wallets').select('user_id, balance'),
    // Totals only, so a visitor sees real admin and point numbers
    // without reading anyone's wallet or roles.
    supabase.rpc('kingdom_totals'),
  ]);

  const guilds = guildOptions(guildRes.error ? [] : ((guildRes.data ?? []) as Guild[]));
  const slugById = new Map(guilds.map((g) => [g.id, g.slug]));
  const leaderIds = new Set(
    (leadersRes.error ? [] : (leadersRes.data ?? [])).map((l) => l.user_id as string),
  );
  const roleKeys = new Map<string, string[]>();
  if (!rolesRes.error) {
    for (const r of rolesRes.data ?? []) {
      const embedded = r.roles as unknown as { key: string } | { key: string }[] | null;
      const key = Array.isArray(embedded) ? embedded[0]?.key : embedded?.key;
      if (key)
        roleKeys.set(r.user_id as string, [...(roleKeys.get(r.user_id as string) ?? []), key]);
    }
  }
  const balances = new Map<string, number>(
    (walletsRes.error ? [] : (walletsRes.data ?? [])).map((w) => [
      w.user_id as string,
      Number(w.balance ?? 0),
    ]),
  );

  const membersBySlug = new Map<string, GuildMember[]>(guilds.map((g) => [g.slug, []]));
  const everyone: GuildMember[] = [];
  const counted = new Set<string>();
  for (const p of profiles) {
    if (p.status === 'banned') continue;
    counted.add(nameKey(p.username));
    const slug =
      (p.guild_id ? slugById.get(p.guild_id) : undefined) ?? p.pending_guild_slug ?? undefined;
    const keys = roleKeys.get(p.id) ?? [];
    const seen = p.last_seen ?? p.updated_at ?? null;
    const member: GuildMember = {
      id: p.id,
      username: p.username,
      anime_nickname: p.anime_nickname,
      title: p.title ?? '',
      avatar_url: p.avatar_url,
      guild_id: p.guild_id,
      pending_guild_slug: p.pending_guild_slug ?? null,
      last_seen: seen,
      updated_at: p.updated_at ?? null,
      rank_definitions: p.rank_definitions,
      points: balances.get(p.id) ?? 0,
      isPresident: keys.includes('president') || keys.includes('founder'),
      isAdmin: keys.includes('admin') || leaderIds.has(p.id),
      isActive: isRecentlyActive(seen),
      isOnline: isOnlineNow(seen),
    };
    everyone.push(member);
    if (slug && membersBySlug.has(slug)) membersBySlug.get(slug)!.push(member);
  }

  // Accounts registered on this device, unless the database already has
  // the same name (then that member is counted once, from the database).
  for (const a of localAccounts()) {
    if (counted.has(nameKey(a.username))) continue;
    const admin = memberAdminFor(a.username);
    const bannedUntil = admin.bannedUntil ? new Date(admin.bannedUntil).getTime() : 0;
    if (
      (admin.status === 'banned' || admin.status === 'kicked') &&
      !(bannedUntil && bannedUntil < Date.now())
    )
      continue;
    counted.add(nameKey(a.username));
    const granted = localRolesFor(a.username);
    const topSeat = granted.some((k) => ['vice_founder', 'emperor', 'vice_emperor'].includes(k));
    const member: GuildMember = {
      id: a.id,
      username: a.username,
      anime_nickname: a.nickname || a.username,
      title: admin.title || loadProgress(a.id).title,
      avatar_url: a.avatar || null,
      guild_id: null,
      pending_guild_slug: a.guildSlug,
      last_seen: a.lastSeen,
      updated_at: a.lastSeen,
      rank_definitions: localRankFor(a.username),
      points: loadProgress(a.id).balance,
      isPresident: a.president || topSeat,
      isAdmin:
        granted.includes('admin') ||
        granted.includes('admiral') ||
        isBranchAdmin(a.username, a.guildSlug),
      isActive: isRecentlyActive(a.lastSeen),
      isOnline: isOnlineNow(a.lastSeen),
    };
    everyone.push(member);
    if (a.guildSlug && membersBySlug.has(a.guildSlug)) membersBySlug.get(a.guildSlug)!.push(member);
  }

  // President first, then admins, then most points.
  const weight = (m: GuildMember) => (m.isPresident ? 0 : m.isAdmin ? 1 : 2);
  for (const list of membersBySlug.values())
    list.sort((a, b) => weight(a) - weight(b) || b.points - a.points);

  const statsBySlug = new Map<string, GuildStats>();
  for (const g of guilds) {
    const list = membersBySlug.get(g.slug) ?? [];
    statsBySlug.set(g.slug, {
      members: list.length,
      active: list.filter((m) => m.isActive).length,
      admins: list.filter((m) => m.isAdmin || m.isPresident).length,
      points: list.reduce((sum, m) => sum + m.points, 0),
      place: 0,
    });
  }
  const ranked = [...statsBySlug.entries()]
    .filter(([, s]) => s.points > 0)
    .sort((a, b) => b[1].points - a[1].points);
  ranked.forEach(([slug], i) => {
    statsBySlug.get(slug)!.place = i + 1;
  });

  const totals: GuildStats = {
    members: everyone.length,
    active: everyone.filter((m) => m.isActive).length,
    admins: everyone.filter((m) => m.isAdmin || m.isPresident).length,
    points: everyone.reduce((sum, m) => sum + m.points, 0),
    place: 0,
  };
  const serverTotals = (
    totalsRes.error ? null : (totalsRes.data as { admins?: number; points?: number } | null)
  ) as { admins?: number; points?: number } | null;
  if (serverTotals) {
    totals.admins = Math.max(totals.admins, Number(serverTotals.admins ?? 0));
    totals.points = Math.max(totals.points, Number(serverTotals.points ?? 0));
  }
  return { guilds, membersBySlug, statsBySlug, totals, totalRegistered: everyone.length };
}
