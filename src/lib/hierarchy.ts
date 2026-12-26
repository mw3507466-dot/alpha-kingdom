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
    key: 'sovereignty', name_ar: 'السيادة المطلقة للمملكة', name_en: 'Absolute Sovereignty', icon: '🔱',
    positions: [
      { key: 'founder', name_ar: 'مبرمج', name_en: 'Programmer', icon: '⭐', zero: ['غوكو 🐉'] },
      { key: 'vice_founder', name_ar: 'نائب المبرمج', name_en: 'Vice Programmer', icon: '⭐' },
      { key: 'emperor', name_ar: 'الإمبراطور', name_en: 'Emperor', icon: '🍷', zero: ['ساياما 👑'] },
      { key: 'vice_emperor', name_ar: 'نائب الإمبراطور', name_en: 'Vice Emperor', icon: '♦️', zero: ['توكا 🌕'] },
      { key: 'lord', name_ar: 'اللورد', name_en: 'Lord', icon: '⚜️', zero: ['سانجي 🧚'] },
      { key: 'vice_lord', name_ar: 'نائب اللورد', name_en: 'Vice Lord', icon: '🔱' },
      { key: 'marquis', name_ar: 'المركيز', name_en: 'Marquis', icon: '🎭', zero: ['إيساغي 🪽'] },
      { key: 'vice_marquis', name_ar: 'نائب المركيز', name_en: 'Vice Marquis', icon: '💠', multi: true, zero: ['سونغ 🐉', 'غوكو بلاك 🍂'] },
    ],
  },
  {
    key: 'dreamland', name_ar: 'الرتب الجيوسية لدريم لاند', name_en: 'Dreamland Gorosei Ranks', icon: '🌌',
    positions: [
      { key: 'gorosei', name_ar: 'الجيوسي', name_en: 'Gorosei', icon: '☀️', zero: ['باين 🪉'] },
      { key: 'dream_lord', name_ar: 'لورد قطاع دريم', name_en: 'Dream Sector Lord', icon: '🌑' },
      { key: 'vice_gorosei', name_ar: 'نائب الجيوسي', name_en: 'Vice Gorosei', icon: '⚓' },
      { key: 'count', name_ar: 'الكونت', name_en: 'Count', icon: '🦋' },
      { key: 'vice_counts', name_ar: 'نواب الكونت', name_en: 'Vice Counts', icon: '🎱', multi: true },
      { key: 'yonko', name_ar: 'اليونكو', name_en: 'Yonko', icon: '⚜️', multi: true },
      { key: 'quincy', name_ar: 'الكوينشي', name_en: 'Quincy', icon: '❄️', multi: true },
      { key: 'sinoso', name_ar: 'سينوسو', name_en: 'Sinoso', icon: '⚔️', zero: ['غوجو'] },
    ],
  },
  {
    key: 'royal', name_ar: 'الرتب الملكية السامية', name_en: 'Supreme Royal Ranks', icon: '👑',
    positions: [
      { key: 'king', name_ar: 'الملك KING', name_en: 'King', icon: '☀️', zero: ['اكازا 🐉'] },
      { key: 'vice_kings', name_ar: 'نواب الملك', name_en: 'Vice Kings', icon: '🌤️', multi: true },
      { key: 'princes', name_ar: 'الأمراء', name_en: 'Princes', icon: '☁️', multi: true, zero: ['شيكامارو ⚡'] },
      { key: 'vice_princes', name_ar: 'نواب الأمراء', name_en: 'Vice Princes', icon: '🌙', multi: true },
    ],
  },
  {
    key: 'ducal', name_ar: 'الرتب الدوقية المهيبة', name_en: 'Grand Ducal Ranks', icon: '⚖️',
    positions: [
      { key: 'duke', name_ar: 'الدوق / الدوقة', name_en: 'Duke / Duchess', icon: '🌕' },
      { key: 'vice_dukes', name_ar: 'نواب الدوق / الدوقة', name_en: 'Vice Dukes', icon: '🌑', multi: true },
    ],
  },
  {
    key: 'raftel', name_ar: 'الرتب الإدارية لنقابة رافتيل', name_en: 'Raftel Guild Admin Ranks', icon: '⚔️',
    positions: [
      { key: 'admiral', name_ar: 'الآدميرال', name_en: 'Admiral', icon: '💫', zero: ['زينيتسو 🍃'] },
      { key: 'vice_admirals', name_ar: 'نواب الآدميرال', name_en: 'Vice Admirals', icon: '🌧️', multi: true, zero: ['آيزين 🔥'] },
      { key: 'lieutenant', name_ar: 'الملازم', name_en: 'Lieutenant', icon: '💥', multi: true },
      { key: 'brigadier', name_ar: 'العميد', name_en: 'Brigadier', icon: '🏮', multi: true, zero: ['سوكونا'] },
      { key: 'shichibukai', name_ar: 'التشيبوكاي', name_en: 'Shichibukai', icon: '🪐', multi: true },
      { key: 'pawn_giver', name_ar: 'مانح بيدق', name_en: 'Pawn Giver', icon: '⚖️', zero: ['باور'] },
      { key: 'banner_giver', name_ar: 'مانح راية', name_en: 'Banner Giver', icon: '❄️' },
      { key: 'training_supervisor', name_ar: 'مشرف تدريبي', name_en: 'Training Supervisor', icon: '🏮', multi: true },
    ],
  },
  {
    key: 'honor', name_ar: 'لوحة الشرف والتميز', name_en: 'Honor & Excellence Board', icon: '✨',
    positions: [
      { key: 'interaction_king', name_ar: 'ملك التفاعل', name_en: 'Interaction King', icon: '🎭', zero: ['سوكونا'] },
      { key: 'debate_king', name_ar: 'ملك النقاشات', name_en: 'Debate King', icon: '☕' },
      { key: 'events_king', name_ar: 'ملك الفعاليات', name_en: 'Events King', icon: '🎊' },
      { key: 'golden_member', name_ar: 'العضو الذهبي', name_en: 'Golden Member', icon: '🪄', multi: true },
      { key: 'golden_admin', name_ar: 'المشرف الذهبي', name_en: 'Golden Admin', icon: '⭐', multi: true },
      { key: 'publishing_king', name_ar: 'ملك النشر', name_en: 'Publishing King', icon: '📤' },
      { key: 'frozen_slacker', name_ar: 'المتخاذل المجمد', name_en: 'Frozen Slacker', icon: '🧊', multi: true },
    ],
  },
];

export const ALL_POSITIONS: Position[] = POSITION_GROUPS.flatMap((g) => g.positions);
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
  } catch { /* private mode */ }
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
