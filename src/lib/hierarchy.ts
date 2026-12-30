import { supabase } from './supabase';
import { backendDown } from './localAccounts';

// Rank structure shown inside every branch. The names from the group
// description are the starting holders in ZERO; the president edits them
// from the admin panel and the changes sync once the database is ready.

export interface Position {
  key: string;
  name_ar: string;
  name_en: string;
  icon: string;
  multi?: boolean; // seats that can hold more than one person
  zero?: string[]; // starting holders in ZERO
}

export interface PositionGroup {
  key: string;
  name_ar: string;
  name_en: string;
  icon: string;
  positions: Position[];
}

export const POSITION_GROUPS: PositionGroup[] = [
  {
    key: 'sovereignty',
    name_ar: 'السيادة المطلقة للمملكة',
    name_en: 'Absolute Sovereignty',
    icon: '🔱',
    positions: [
      { key: 'founder', name_ar: 'المؤسس', name_en: 'Founder', icon: '🌟' },
      { key: 'vice_founder', name_ar: 'نائب المؤسس', name_en: 'Vice Founder', icon: '🌟' },
      { key: 'emperor', name_ar: 'الإمبراطور', name_en: 'Emperor', icon: '🍷' },
      {
        key: 'vice_emperor',
        name_ar: 'نواب الإمبراطور',
        name_en: 'Vice Emperors',
        icon: '♦️',
        multi: true,
      },
      { key: 'lord', name_ar: 'اللورد', name_en: 'Lord', icon: '⚜️' },
      { key: 'vice_lord', name_ar: 'نواب اللورد', name_en: 'Vice Lords', icon: '🔱', multi: true },
      { key: 'marquis', name_ar: 'الماركيز', name_en: 'Marquis', icon: '🎭' },
      {
        key: 'vice_marquis',
        name_ar: 'نواب الماركيز',
        name_en: 'Vice Marquises',
        icon: '🎭',
        multi: true,
      },
    ],
  },
  {
    key: 'dreamland',
    name_ar: 'الرتب الجيروسية لدريم لاند',
    name_en: 'Dreamland Gorosei Ranks',
    icon: '🌌',
    positions: [
      { key: 'gorosei', name_ar: 'الجيروسي', name_en: 'Gorosei', icon: '☀️' },
      { key: 'dream_lord', name_ar: 'لورد قطاع دريم', name_en: 'Dream Sector Lord', icon: '🌑' },
      {
        key: 'vice_gorosei',
        name_ar: 'نواب الجيروسي',
        name_en: 'Vice Gorosei',
        icon: '⚓',
        multi: true,
      },
      { key: 'count', name_ar: 'الكونت', name_en: 'Count', icon: '🦋' },
      {
        key: 'vice_counts',
        name_ar: 'نواب الكونت',
        name_en: 'Vice Counts',
        icon: '🎱',
        multi: true,
      },
      { key: 'yonko', name_ar: 'اليونكو', name_en: 'Yonko', icon: '⚜️', multi: true },
      { key: 'quincy', name_ar: 'الكوينشي', name_en: 'Quincy', icon: '❄️', multi: true },
      { key: 'sinoso', name_ar: 'سينوسو', name_en: 'Sinoso', icon: '⚔️' },
    ],
  },
  {
    key: 'royal',
    name_ar: 'الرتب الملكية السامية',
    name_en: 'Supreme Royal Ranks',
    icon: '👑',
    positions: [
      { key: 'king', name_ar: 'الملك KING', name_en: 'King', icon: '☀️' },
      { key: 'vice_kings', name_ar: 'نواب الملك', name_en: 'Vice Kings', icon: '🌤️', multi: true },
      { key: 'princes', name_ar: 'الأمراء', name_en: 'Princes', icon: '☁️', multi: true },
      {
        key: 'vice_princes',
        name_ar: 'نواب الأمراء',
        name_en: 'Vice Princes',
        icon: '🌙',
        multi: true,
      },
    ],
  },
];
export const ALL_POSITIONS: Position[] = POSITION_GROUPS.flatMap((g) => g.positions);
export const POSITION_ORDER: Record<string, number> = {
  founder: 1,
  vice_founder: 2,
  emperor: 3,
  vice_emperor: 4,
  lord: 5,
  vice_lord: 6,
  marquis: 7,
  vice_marquis: 8,
  gorosei: 9,
  dream_lord: 10,
  vice_gorosei: 11,
  count: 12,
  vice_counts: 13,
  yonko: 14,
  quincy: 15,
  sinoso: 16,
  king: 17,
  vice_kings: 18,
  princes: 19,
  vice_princes: 20,
};
export const positionByKey = (key: string) => ALL_POSITIONS.find((p) => p.key === key);

// The member's highest guild seat, for their profile badge. Guild
// positions live in guild_positions, not user_roles, so the profile
// must read them or an assignment never shows there.
export function topPositionName(
  rows: Array<{ guild_slug: string; position_key: string }>,
  lang: string,
): string {
  const top = [...rows]
    .filter((r) => positionByKey(r.position_key))
    .sort(
      (a, b) =>
        (POSITION_ORDER[a.position_key] ?? 99) - (POSITION_ORDER[b.position_key] ?? 99),
    )[0];
  if (!top) return '';
  const pos = positionByKey(top.position_key)!;
  return lang === 'ar' ? pos.name_ar : pos.name_en;
}

// slug -> position key -> holder names (president edits kept on this device
// until the database table is there)
export type PositionHolders = Record<string, Record<string, string[]>>;

const LOCAL_KEY = 'ak-positions';

export function localHolders(): PositionHolders {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '{}') as PositionHolders;
  } catch {
    return {};
  }
}

export function saveLocalHolders(all: PositionHolders) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(all));
  } catch {
    /* private mode */
  }
}

// Database rows are the shared truth once they load. Local edits only
// fill in while the database table is not reachable.
export function holdersFor(
  slug: string,
  position: Position,
  local: PositionHolders,
  db: PositionHolders | null = null,
): string[] {
  if (db) return db[slug]?.[position.key] ?? [];
  const edited = local[slug]?.[position.key];
  if (edited) return edited;
  return slug === 'zero' ? (position.zero ?? []) : [];
}

export async function fetchDbHolders(): Promise<PositionHolders | null> {
  const res = await supabase
    .from('guild_positions')
    .select('guild_slug, position_key, holder_name')
    .order('created_at');
  if (res.error) return null;
  const out: PositionHolders = {};
  for (const row of res.data ?? []) {
    const slug = row.guild_slug as string;
    const key = row.position_key as string;
    out[slug] = out[slug] ?? {};
    out[slug][key] = [...(out[slug][key] ?? []), row.holder_name as string];
  }
  return out;
}

// Only a registered member can hold a position, by their current
// username. A random name or an old display nickname is refused here
// and again on the server, so no free-text holder is ever stored.
async function registeredUsername(name: string): Promise<string> {
  const clean = name.trim();
  const pattern = clean.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data, error } = await supabase
    .from('profiles')
    .select('username')
    .ilike('username', pattern)
    .maybeSingle();
  if (error) throw error;
  if (!data?.username) throw new Error('member_not_registered');
  return data.username as string;
}

// Add or remove one holder. A one-person seat replaces its old holder.
// The database decides first; a refused change is reported, not hidden
// behind a local-only edit nobody else can see.
export async function setHolder(
  slug: string,
  position: Position,
  name: string,
  remove: boolean,
): Promise<PositionHolders> {
  const holder = remove ? name.trim() : await registeredUsername(name);
  const local = localHolders();
  const db = await fetchDbHolders();
  const current = holdersFor(slug, position, local, db);
  const next = remove
    ? current.filter((n) => n !== holder)
    : position.multi
      ? [...new Set([...current, holder])]
      : [holder];
  const { error } = await supabase.rpc('set_guild_position', {
    p_guild_slug: slug,
    p_position_key: position.key,
    p_holder_name: holder,
    p_remove: remove,
    p_replace: !remove && !position.multi,
  });
  // Removing a stale local holder may finish on this device, but an
  // assignment the server refused must never look done.
  if (error && !(remove && backendDown(error))) throw error;
  if (!remove) {
    // "Done" only once the holder is really visible in the shared list.
    const saved = await fetchDbHolders();
    if (!saved?.[slug]?.[position.key]?.includes(holder)) {
      throw new Error('position_not_saved');
    }
  }
  local[slug] = { ...(local[slug] ?? {}), [position.key]: next };
  saveLocalHolders(local);
  return local;
}

// Leadership holders come from the roles table, one source for the
// leadership page, the ranks page and the programmers page, so a name
// appointed in one place shows beside the same title everywhere.
export interface LeaderRow {
  role_key: string;
  name_en: string;
  name_ar: string;
  level: number;
  user_id: string | null;
  username: string | null;
  anime_nickname: string | null;
  contact: string | null;
  has_contact?: boolean | null;
  talk_price?: number | null;
}

// The protected programmers sit at the very bottom of every list, as if
// they were the weakest, while they are really the strongest.
export const PROGRAMMER_KEYS = ['founder', 'president', 'vice_founder'];

// Role key in the database -> title key shown on the ranks page.
const ROLE_TO_TITLE: Record<string, string> = {
  kingdom_founder: 'founder',
  vice_kingdom_founder: 'vice_founder',
};

export const titleKeyForRole = (roleKey: string) => ROLE_TO_TITLE[roleKey] ?? roleKey;

export async function fetchLeadership(): Promise<LeaderRow[]> {
  const { data, error } = await supabase.rpc('get_leadership');
  if (error || !Array.isArray(data)) return [];
  return data as LeaderRow[];
}

export function holdersByTitle(rows: LeaderRow[]): Map<string, LeaderRow[]> {
  const out = new Map<string, LeaderRow[]>();
  for (const row of rows) {
    if (!row.username || PROGRAMMER_KEYS.includes(row.role_key)) continue;
    const key = titleKeyForRole(row.role_key);
    const list = out.get(key) ?? [];
    if (!list.some((r) => r.username === row.username)) list.push(row);
    out.set(key, list);
  }
  return out;
}

export function programmerRows(rows: LeaderRow[]): LeaderRow[] {
  const out: LeaderRow[] = [];
  for (const row of rows) {
    if (!row.username || !PROGRAMMER_KEYS.includes(row.role_key)) continue;
    if (!out.some((r) => r.username === row.username)) out.push(row);
  }
  return out;
}

// A member's real title beside their name: their highest seat, and the
// protected programmers always as «المبرمجين», never founder.
export function titleByUsername(rows: LeaderRow[], lang: string): Map<string, string> {
  const best = new Map<string, LeaderRow>();
  for (const row of rows) {
    if (!row.username) continue;
    const key = row.username.toLowerCase();
    const old = best.get(key);
    if (!old || row.level < old.level) best.set(key, row);
  }
  const out = new Map<string, string>();
  for (const [key, row] of best) {
    out.set(
      key,
      PROGRAMMER_KEYS.includes(row.role_key)
        ? lang === 'ar'
          ? 'المبرمجين'
          : 'Programmers'
        : lang === 'ar'
          ? row.name_ar
          : row.name_en,
    );
  }
  return out;
}
