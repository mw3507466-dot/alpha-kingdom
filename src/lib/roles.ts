// Official hierarchy. The protected programmers (founder/president and
// vice_founder keys) are the strongest seats; "admin" is a branch helper.
export const ROLE_LEVELS: Record<string, number> = {
  founder: 0,
  president: 0,
  vice_founder: 1,
  kingdom_founder: 2,
  vice_kingdom_founder: 3,
  emperor: 2,
  vice_emperor: 3,
  lord: 4,
  vice_lord: 5,
  marquis: 5,
  vice_marquis: 6,
  gorosei: 6,
  dream_lord: 7,
  vice_gorosei: 8,
  count: 8,
  vice_counts: 9,
  yonko: 9,
  quincy: 9,
  sinoso: 10,
  king: 10,
  vice_kings: 11,
  princes: 11,
  vice_princes: 12,
  admiral: 4,
  admin: 5,
};

// ترتيب القيادة: السيادة، الجيروسية، الملكية، الأمير،
// والمبرمجين تحت خالص في العرض مع إنهم الأقوى فعليًا.
export const HIERARCHY = [
  { key: 'kingdom_founder', name_ar: 'المؤسس', name_en: 'Founder', icon: '🌟' },
  { key: 'vice_kingdom_founder', name_ar: 'نائب المؤسس', name_en: 'Vice Founder', icon: '🌟' },
  { key: 'emperor', name_ar: 'الإمبراطور', name_en: 'Emperor', icon: '🍷' },
  { key: 'vice_emperor', name_ar: 'نواب الإمبراطور', name_en: 'Vice Emperors', icon: '♦️' },
  { key: 'lord', name_ar: 'اللورد', name_en: 'Lord', icon: '⚜️' },
  { key: 'vice_lord', name_ar: 'نواب اللورد', name_en: 'Vice Lords', icon: '🔱' },
  { key: 'marquis', name_ar: 'الماركيز', name_en: 'Marquis', icon: '🎭' },
  { key: 'vice_marquis', name_ar: 'نواب الماركيز', name_en: 'Vice Marquises', icon: '🎭' },
  { key: 'gorosei', name_ar: 'الجيروسي', name_en: 'Gorosei', icon: '☀️' },
  { key: 'dream_lord', name_ar: 'لورد قطاع دريم', name_en: 'Dream Sector Lord', icon: '🌑' },
  { key: 'vice_gorosei', name_ar: 'نواب الجيروسي', name_en: 'Vice Gorosei', icon: '⚓' },
  { key: 'count', name_ar: 'الكونت', name_en: 'Count', icon: '🦋' },
  { key: 'vice_counts', name_ar: 'نواب الكونت', name_en: 'Vice Counts', icon: '🎱' },
  { key: 'yonko', name_ar: 'اليونكو', name_en: 'Yonko', icon: '⚜️' },
  { key: 'quincy', name_ar: 'الكوينشي', name_en: 'Quincy', icon: '❄️' },
  { key: 'sinoso', name_ar: 'سينوسو', name_en: 'Sinoso', icon: '⚔️' },
  { key: 'king', name_ar: 'الملك KING', name_en: 'King', icon: '☀️' },
  { key: 'vice_kings', name_ar: 'نواب الملك', name_en: 'Vice Kings', icon: '🌤️' },
  { key: 'princes', name_ar: 'الأمراء', name_en: 'Princes', icon: '☁️' },
  { key: 'vice_princes', name_ar: 'نواب الأمراء', name_en: 'Vice Princes', icon: '🌙' },
  { key: 'admiral', name_ar: 'أمير', name_en: 'Prince', icon: '🛡️' },
  { key: 'programmers', name_ar: 'المبرمجين', name_en: 'Programmers', icon: '💻' },
] as const;

const ALL = [
  'members.view',
  'members.edit',
  'members.ban',
  'members.unban',
  'members.warn',
  'members.kick_request',
  'members.kick',
  'guilds.create',
  'guilds.edit',
  'guilds.manage_members',
  'ranks.assign',
  'ranks.approve_requests',
  'reports.view',
  'reports.manage',
  'wallets.view',
  'wallets.adjust',
  'transactions.review',
  'announcements.publish',
  'tasks.manage',
  'events.manage',
  'achievements.grant',
  'help.manage',
  'settings.manage',
  'audit.view',
  'salaries.manage',
  'titles.manage',
];

const DAY_TO_DAY = ALL.filter((p) => p !== 'settings.manage' && p !== 'members.kick');
const MODERATION = [
  'members.view',
  'members.edit',
  'members.ban',
  'members.unban',
  'members.warn',
  'members.kick_request',
  'ranks.assign',
  'ranks.approve_requests',
  'reports.view',
  'reports.manage',
  'announcements.publish',
  'guilds.manage_members',
  'audit.view',
  'tasks.manage',
  'events.manage',
  'achievements.grant',
  'titles.manage',
];
const BRANCH = [
  'members.view',
  'members.warn',
  'members.kick_request',
  'ranks.approve_requests',
  'reports.view',
  'announcements.publish',
  'guilds.manage_members',
];

export const ROLE_PERMISSIONS: Record<string, string[]> = {
  founder: ALL,
  president: ALL,
  vice_founder: ALL.filter((p) => p !== 'salaries.manage'),
  kingdom_founder: ALL.filter((p) => p !== 'settings.manage'),
  vice_kingdom_founder: ALL.filter((p) => p !== 'settings.manage'),
  emperor: DAY_TO_DAY.filter((p) => p !== 'salaries.manage'),
  lord: MODERATION,
  vice_lord: BRANCH,
  marquis: BRANCH,
  vice_emperor: MODERATION,
  vice_marquis: BRANCH,
  gorosei: MODERATION,
  dream_lord: MODERATION,
  vice_gorosei: BRANCH,
  count: MODERATION,
  vice_counts: BRANCH,
  yonko: BRANCH,
  quincy: BRANCH,
  sinoso: BRANCH,
  king: MODERATION,
  vice_kings: BRANCH,
  princes: BRANCH,
  vice_princes: BRANCH,
  admiral: BRANCH,
  admin: BRANCH,
};

export function roleLevel(keys: string[], isAdmiral = false): number {
  const levels = keys.map((k) => ROLE_LEVELS[k]).filter((v) => v !== undefined);
  if (isAdmiral) levels.push(ROLE_LEVELS.admiral);
  return levels.length ? Math.min(...levels) : 1000;
}

export function permissionsFor(keys: string[], isAdmiral = false): string[] {
  const all = new Set(keys.flatMap((k) => ROLE_PERMISSIONS[k] ?? []));
  if (isAdmiral) for (const p of BRANCH) all.add(p);
  return [...all];
}

// Top seats hold the founder tools (kick approval, salaries, titles).
export function isTopSeat(keys: string[], remembered = false): boolean {
  return remembered || roleLevel(keys) <= 3;
}

export function topRoleName(keys: string[], lang: string, isAdmiral = false): string {
  if (keys.some((k) => ['founder', 'president', 'vice_founder'].includes(k)))
    return lang === 'ar' ? '💻 المبرمجين' : '💻 Programmers';
  const level = roleLevel(keys, isAdmiral);
  const seat = HIERARCHY.find((h) => keys.includes(h.key)) ??
    HIERARCHY.find((h) => ROLE_LEVELS[h.key] === level);
  if (seat) return `${seat.icon} ${lang === 'ar' ? seat.name_ar : seat.name_en}`;
  if (keys.includes('admin')) return lang === 'ar' ? '🛡️ أدمن' : '🛡️ Admin';
  return '';
}
