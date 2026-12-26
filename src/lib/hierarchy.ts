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
  {
    key: 'programmers',
    name_ar: 'المبرمجين',
    name_en: 'Programmers',
    icon: '💻',
    positions: [
      { key: 'programmer', name_ar: 'المبرمج', name_en: 'Programmer', icon: '💻', multi: true },
      {
        key: 'vice_programmer',
        name_ar: 'نائب المبرمج',
        name_en: 'Vice Programmer',
        icon: '🖥️',
        multi: true,
      },
    ],
  },
];
export const ALL_POSITIONS: Position[] = POSITION_GROUPS.flatMap((g) => g.positions);
export const POSITION_ORDER: Record<string, number> = {
  programmer: 1,
  vice_programmer: 2,
  founder: 3,
  vice_founder: 4,
  emperor: 5,
  vice_emperor: 6,
  lord: 7,
  vice_lord: 8,
  marquis: 9,
  gorosei: 10,
  dream_lord: 11,
  vice_gorosei: 12,
  count: 13,
  vice_counts: 14,
  yonko: 15,
  quincy: 16,
  sinoso: 17,
  king: 18,
  vice_kings: 19,
  princes: 20,
  vice_princes: 21,
};
export const positionByKey = (key: string) => ALL_POSITIONS.find((p) => p.key === key);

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

// Add or remove one holder. A one-person seat replaces its old holder.
// The database decides first; a refused change is reported, not hidden
// behind a local-only edit nobody else can see.
export async function setHolder(
  slug: string,
  position: Position,
  name: string,
  remove: boolean,
): Promise<PositionHolders> {
  const local = localHolders();
  const db = await fetchDbHolders();
  const current = holdersFor(slug, position, local, db);
  const next = remove
    ? current.filter((n) => n !== name)
    : position.multi
      ? [...new Set([...current, name])]
      : [name];
  const { error } = await supabase.rpc('set_guild_position', {
    p_guild_slug: slug,
    p_position_key: position.key,
    p_holder_name: name,
    p_remove: remove,
    p_replace: !remove && !position.multi,
  });
  if (error && !backendDown(error)) throw error;
  local[slug] = { ...(local[slug] ?? {}), [position.key]: next };
  saveLocalHolders(local);
  return local;
}
