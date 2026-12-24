import { supabase } from './supabase';
import { guildOptions } from './guilds';
import type { Guild, Rank } from '../types/models';

// Branch numbers and member lists, read in a way that never breaks the page:
// when the database is empty or not set up yet every query just comes back
// empty and the six official branches show with zero numbers.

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

// Active = seen in the last 7 days.
const ACTIVE_MS = 7 * 24 * 60 * 60 * 1000;
export const isRecentlyActive = (iso: string | null | undefined) =>
  Boolean(iso) && Date.now() - new Date(iso as string).getTime() < ACTIVE_MS;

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
}

export async function fetchKingdom(): Promise<KingdomData> {
  const [guildRes, profiles, leadersRes, rolesRes, walletsRes] = await Promise.all([
    supabase.from('guilds').select('*').eq('is_archived', false).order('name'),
    fetchProfiles(),
    supabase.from('guild_leaders').select('guild_id, user_id').eq('is_active', true),
    supabase.from('user_roles').select('user_id, roles(key)'),
    supabase.from('wallets').select('user_id, balance'),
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
      if (key) roleKeys.set(r.user_id as string, [...(roleKeys.get(r.user_id as string) ?? []), key]);
    }
  }
  const balances = new Map<string, number>(
    (walletsRes.error ? [] : (walletsRes.data ?? [])).map((w) => [
      w.user_id as string,
      Number(w.balance ?? 0),
    ]),
  );

  const membersBySlug = new Map<string, GuildMember[]>(guilds.map((g) => [g.slug, []]));
  for (const p of profiles) {
    if (p.status === 'banned') continue;
    const slug =
      (p.guild_id ? slugById.get(p.guild_id) : undefined) ?? p.pending_guild_slug ?? undefined;
    if (!slug || !membersBySlug.has(slug)) continue;
    const keys = roleKeys.get(p.id) ?? [];
    const seen = p.last_seen ?? p.updated_at ?? null;
    membersBySlug.get(slug)!.push({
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
    });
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

  const totals = emptyStats();
  for (const s of statsBySlug.values()) {
    totals.members += s.members;
    totals.active += s.active;
    totals.admins += s.admins;
    totals.points += s.points;
  }
  return { guilds, membersBySlug, statsBySlug, totals };
}
