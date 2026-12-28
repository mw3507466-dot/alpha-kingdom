import { localAccounts, nameKey, type LocalAccount } from './localAccounts';
import { loadProgress, saveProgress } from './progress';
import type { Contact, Rank } from '../types/models';

// Admin choices kept on this device while the kingdom database is not set
// up yet: branch admins, administrative roles and member ranks. The admin
// panel lists come from here whenever the database tables answer nothing,
// so the selects are never empty. Once a real database is connected its
// rows win and these stay as the on-device copy.

export interface LocalRole {
  id: string;
  key: string;
  name_ar: string;
  name_en: string;
  level: number;
}

// Same seats the roles table is seeded with, minus the programmers
// (founder/president/vice_founder are never granted from the panel).
export const LOCAL_ROLES: LocalRole[] = [
  { id: 'local-role-kingdom_founder', key: 'kingdom_founder', name_ar: 'المؤسس', name_en: 'Founder', level: 2 },
  { id: 'local-role-vice_kingdom_founder', key: 'vice_kingdom_founder', name_ar: 'نائب المؤسس', name_en: 'Vice Founder', level: 3 },
  { id: 'local-role-emperor', key: 'emperor', name_ar: 'الإمبراطور', name_en: 'Emperor', level: 2 },
  { id: 'local-role-vice_emperor', key: 'vice_emperor', name_ar: 'نواب الإمبراطور', name_en: 'Vice Emperors', level: 3 },
  { id: 'local-role-lord', key: 'lord', name_ar: 'اللورد', name_en: 'Lord', level: 4 },
  { id: 'local-role-vice_lord', key: 'vice_lord', name_ar: 'نواب اللورد', name_en: 'Vice Lords', level: 5 },
  { id: 'local-role-marquis', key: 'marquis', name_ar: 'الماركيز', name_en: 'Marquis', level: 5 },
  { id: 'local-role-vice_marquis', key: 'vice_marquis', name_ar: 'نواب الماركيز', name_en: 'Vice Marquises', level: 6 },
  { id: 'local-role-gorosei', key: 'gorosei', name_ar: 'الجيروسي', name_en: 'Gorosei', level: 6 },
  { id: 'local-role-dream_lord', key: 'dream_lord', name_ar: 'لورد قطاع دريم', name_en: 'Dream Sector Lord', level: 7 },
  { id: 'local-role-vice_gorosei', key: 'vice_gorosei', name_ar: 'نواب الجيروسي', name_en: 'Vice Gorosei', level: 8 },
  { id: 'local-role-count', key: 'count', name_ar: 'الكونت', name_en: 'Count', level: 8 },
  { id: 'local-role-vice_counts', key: 'vice_counts', name_ar: 'نواب الكونت', name_en: 'Vice Counts', level: 9 },
  { id: 'local-role-yonko', key: 'yonko', name_ar: 'اليونكو', name_en: 'Yonko', level: 9 },
  { id: 'local-role-quincy', key: 'quincy', name_ar: 'الكوينشي', name_en: 'Quincy', level: 9 },
  { id: 'local-role-sinoso', key: 'sinoso', name_ar: 'سينوسو', name_en: 'Sinoso', level: 10 },
  { id: 'local-role-king', key: 'king', name_ar: 'الملك KING', name_en: 'King', level: 10 },
  { id: 'local-role-vice_kings', key: 'vice_kings', name_ar: 'نواب الملك', name_en: 'Vice Kings', level: 11 },
  { id: 'local-role-princes', key: 'princes', name_ar: 'الأمراء', name_en: 'Princes', level: 11 },
  { id: 'local-role-vice_princes', key: 'vice_princes', name_ar: 'نواب الأمراء', name_en: 'Vice Princes', level: 12 },
  { id: 'local-role-admiral', key: 'admiral', name_ar: 'أمير', name_en: 'Prince', level: 4 },
  { id: 'local-role-admin', key: 'admin', name_ar: 'أدمن', name_en: 'Admin', level: 5 },
];

// Same ladder the rank_definitions table is seeded with.
export const LOCAL_RANKS: Rank[] = [
  { id: 'local-rank-1', level: 1, name_ar: 'عضو', name_en: 'Member' },
  { id: 'local-rank-2', level: 2, name_ar: 'حامل راية', name_en: 'Flag Bearer' },
  { id: 'local-rank-3', level: 3, name_ar: 'حامل بيرق', name_en: 'Banner Bearer' },
  { id: 'local-rank-4', level: 4, name_ar: 'ملازم', name_en: 'Lieutenant' },
  { id: 'local-rank-5', level: 5, name_ar: 'تشيبوكاي', name_en: 'Shichibukai' },
  { id: 'local-rank-6', level: 6, name_ar: 'عميد', name_en: 'Commodore' },
  { id: 'local-rank-7', level: 7, name_ar: 'نائب أدميرال', name_en: 'Vice Admiral' },
  { id: 'local-rank-8', level: 8, name_ar: 'أدميرال', name_en: 'Admiral' },
];

// Database rows win; the on-device list only fills an empty answer.
// The protected programmers show as «المبرمجين» whatever the row says,
// and the old president names never reach the screen.
const seatNames: Record<string, [string, string]> = {
  founder: ['المبرمجين', 'Programmers'],
  president: ['المبرمجين', 'Programmers'],
  vice_founder: ['المبرمجين', 'Programmers'],
  admiral: ['أمير', 'Prince'],
};

const ROLE_ORDER = LOCAL_ROLES.map((r) => r.key);
export const roleOptions = (fromDb: LocalRole[] | null | undefined): LocalRole[] => {
  const base = fromDb && fromDb.length > 0 ? fromDb : LOCAL_ROLES;
  const withFounder = [
    ...base,
    ...LOCAL_ROLES.filter((r) => !base.some((b) => b.key === r.key)),
  ];
  return withFounder
    .filter((r) => !['founder', 'president', 'vice_founder'].includes(r.key))
    .map((r) =>
      seatNames[r.key] ? { ...r, name_ar: seatNames[r.key][0], name_en: seatNames[r.key][1] } : r,
    )
    .sort(
      (a, b) =>
        (ROLE_ORDER.indexOf(a.key) + 1 || 99) - (ROLE_ORDER.indexOf(b.key) + 1 || 99),
    );
};

// The numbered ladder stops at admiral; emperor and the old president
// rows above it are not ranks anymore.
export const rankOptions = (fromDb: Rank[] | null | undefined): Rank[] =>
  (fromDb && fromDb.length > 0 ? fromDb : LOCAL_RANKS)
    .filter((r) => r.level <= 8)
    .map((r) => (r.level === 1 ? { ...r, name_ar: 'عضو', name_en: 'Member' } : r))
    .sort((a, b) => a.level - b.level);

// Old database rows still carry the president/emperor ladder names.
// They never reach the screen: the protected programmers are
// «المبرمجين», and there is no president rank at all.
export function displayRankName(
  rank: Rank | null | undefined,
  lang: string,
): string {
  if (!rank) return '';
  const ar = rank.name_ar ?? '';
  if (ar.includes('رئيس') || (rank.name_en ?? '').toLowerCase().includes('president'))
    return lang === 'ar' ? 'المبرمجين' : 'Programmers';
  if (rank.level <= 1) return lang === 'ar' ? 'عضو' : 'Member';
  return lang === 'ar' ? ar : (rank.name_en ?? ar);
}

const BRANCH_ADMINS_KEY = 'ak-branch-admins';
const ROLES_KEY = 'ak-local-roles';
const RANKS_KEY = 'ak-local-ranks';

function readMap<T>(key: string): Record<string, T> {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, T>;
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function writeMap<T>(key: string, value: Record<string, T>) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode */
  }
}

export function findLocalMember(username: string): LocalAccount | null {
  const key = nameKey(username);
  return localAccounts().find((a) => nameKey(a.username) === key) ?? null;
}

// slug -> usernames who help run that branch on this device.
export function branchAdmins(slug: string): string[] {
  const list = readMap<string[]>(BRANCH_ADMINS_KEY)[slug];
  return Array.isArray(list) ? list : [];
}

export function isBranchAdmin(username: string, slug?: string | null): boolean {
  const key = nameKey(username);
  const all = readMap<string[]>(BRANCH_ADMINS_KEY);
  const lists = slug ? [all[slug] ?? []] : Object.values(all);
  return lists.some((list) => Array.isArray(list) && list.some((n) => nameKey(n) === key));
}

export function setBranchAdmin(slug: string, username: string, remove: boolean): string[] {
  const all = readMap<string[]>(BRANCH_ADMINS_KEY);
  const current = Array.isArray(all[slug]) ? all[slug] : [];
  const key = nameKey(username);
  const next = remove
    ? current.filter((n) => nameKey(n) !== key)
    : current.some((n) => nameKey(n) === key)
      ? current
      : [...current, username.trim()];
  all[slug] = next;
  writeMap(BRANCH_ADMINS_KEY, all);
  return next;
}

export function clearBranchAdmins(slug: string): string[] {
  const all = readMap<string[]>(BRANCH_ADMINS_KEY);
  all[slug] = [];
  writeMap(BRANCH_ADMINS_KEY, all);
  return [];
}

// username -> administrative role keys granted on this device.
export function localRolesFor(username: string): string[] {
  const list = readMap<string[]>(ROLES_KEY)[nameKey(username)];
  return Array.isArray(list) ? list : [];
}

export function setLocalRole(username: string, roleKey: string, remove: boolean): string[] {
  const all = readMap<string[]>(ROLES_KEY);
  const key = nameKey(username);
  const current = Array.isArray(all[key]) ? all[key] : [];
  const next = remove ? current.filter((k) => k !== roleKey) : [...new Set([...current, roleKey])];
  all[key] = next;
  writeMap(ROLES_KEY, all);
  return next;
}

// username -> rank id assigned on this device.
export function localRankFor(username: string): Rank | null {
  const id = readMap<string>(RANKS_KEY)[nameKey(username)];
  return LOCAL_RANKS.find((r) => r.id === id) ?? null;
}

export function setLocalRank(username: string, rankId: string): Rank | null {
  const all = readMap<string>(RANKS_KEY);
  all[nameKey(username)] = rankId;
  writeMap(RANKS_KEY, all);
  return localRankFor(username);
}

// ---------------------------------------------------------------------------
// President tools on this device. While the kingdom tables are missing the
// panel writes here instead of failing: warnings, mutes, bans, kicks, money,
// titles, salaries, kick/rank requests, reports, contacts and an audit log.
// Everything is keyed by username so it survives the member logging in again.

export const MEMBER_ADMIN_KEY = 'ak-member-admin';
export const KICK_REQUESTS_KEY = 'ak-kick-requests';
export const RANK_REQUESTS_KEY = 'ak-rank-requests';
export const REPORTS_KEY = 'ak-reports';
export const CONTACTS_KEY = 'ak-contacts';
export const AUDIT_KEY = 'ak-audit';
export const ARCHIVED_GUILDS_KEY = 'ak-archived-guilds';

export interface LocalWarning {
  id: string;
  reason: string;
  at: string;
  by: string;
}

export interface LocalMemberAdmin {
  username: string;
  title: string;
  salary: number;
  lastPaidPeriod: string;
  status: 'active' | 'muted' | 'banned' | 'kicked';
  mutedUntil: string | null;
  bannedUntil: string | null;
  warnings: LocalWarning[];
}

export interface LocalKickRequest {
  id: string;
  username: string;
  requestedBy: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  note: string;
  created_at: string;
}

export interface LocalRankRequest {
  id: string;
  username: string;
  rank: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  note: string;
  created_at: string;
}

export interface LocalReport {
  id: string;
  reporter: string;
  reported: string;
  category: string;
  description: string;
  status: string;
  created_at: string;
}

export interface LocalAuditEntry {
  id: string;
  action: string;
  target: string;
  actor: string;
  created_at: string;
}

function readList<T>(key: string): T[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '[]') as T[];
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeList<T>(key: string, value: T[]) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode */
  }
}

const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// Whole numbers only, typed as digits: "10.5", "-5", "1e3" and blanks are
// all refused so a stray keystroke never becomes a balance change.
export function parseAmountInput(value: string, allowZero = false, cap = 1_000_000): number | null {
  const text = value.trim();
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  if (!Number.isSafeInteger(n) || n > cap) return null;
  if (allowZero ? n < 0 : n <= 0) return null;
  return n;
}

export function validWhatsappLink(value: string): boolean {
  const text = value.trim();
  if (!text) return true;
  try {
    const url = new URL(text);
    return (
      url.protocol === 'https:' &&
      (url.hostname === 'chat.whatsapp.com' || url.hostname === 'wa.me') &&
      url.pathname.length > 1
    );
  } catch {
    return false;
  }
}

// Salaries are weekly; the ISO week is the period a payment belongs to, so
// paying twice in the same week can never double-pay.
export function isoWeekPeriod(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function localAudit(): LocalAuditEntry[] {
  return readList<LocalAuditEntry>(AUDIT_KEY);
}

export function appendLocalAudit(action: string, target = '', actor = ''): LocalAuditEntry {
  const entry: LocalAuditEntry = {
    id: newId('local-audit'),
    action,
    target,
    actor,
    created_at: new Date().toISOString(),
  };
  writeList(AUDIT_KEY, [entry, ...localAudit()].slice(0, 200));
  return entry;
}

const blankMemberAdmin = (username: string): LocalMemberAdmin => ({
  username,
  title: '',
  salary: 0,
  lastPaidPeriod: '',
  status: 'active',
  mutedUntil: null,
  bannedUntil: null,
  warnings: [],
});

export function memberAdminFor(username: string): LocalMemberAdmin {
  const saved = readMap<Partial<LocalMemberAdmin>>(MEMBER_ADMIN_KEY)[nameKey(username)];
  return {
    ...blankMemberAdmin(username.trim()),
    ...(saved ?? {}),
    warnings: saved?.warnings ?? [],
  };
}

export function allMemberAdmins(): LocalMemberAdmin[] {
  return Object.values(readMap<Partial<LocalMemberAdmin>>(MEMBER_ADMIN_KEY)).map((saved) => ({
    ...blankMemberAdmin(saved.username ?? ''),
    ...saved,
    warnings: saved.warnings ?? [],
  }));
}

function saveMemberAdmin(entry: LocalMemberAdmin): LocalMemberAdmin {
  const all = readMap<LocalMemberAdmin>(MEMBER_ADMIN_KEY);
  all[nameKey(entry.username)] = entry;
  writeMap(MEMBER_ADMIN_KEY, all);
  return entry;
}

function requireLocalMember(username: string): LocalAccount {
  const member = findLocalMember(username);
  if (!member) throw new Error('local_user_not_found');
  return member;
}

function requireReason(reason: string): string {
  const text = reason.trim();
  if (!text) throw new Error('reason_required');
  return text.slice(0, 500);
}

export function warnLocalMember(username: string, reason: string, actor = ''): LocalMemberAdmin {
  const member = requireLocalMember(username);
  const entry = memberAdminFor(member.username);
  entry.warnings = [
    {
      id: newId('local-warning'),
      reason: requireReason(reason),
      at: new Date().toISOString(),
      by: actor,
    },
    ...entry.warnings,
  ];
  saveMemberAdmin(entry);
  appendLocalAudit('warn', member.username, actor);
  return entry;
}

export function localWarnings(): Array<{
  id: string;
  username: string;
  reason: string;
  created_at: string;
}> {
  return allMemberAdmins()
    .flatMap((entry) =>
      entry.warnings.map((w) => ({
        id: w.id,
        username: entry.username,
        reason: w.reason,
        created_at: w.at,
      })),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

// kind follows the ban_member RPC names: mute / temporary / permanent.
export function sanctionLocalMember(
  username: string,
  kind: 'mute' | 'temporary' | 'permanent',
  reason: string,
  actor = '',
  hours = 24,
): LocalMemberAdmin {
  const member = requireLocalMember(username);
  requireReason(reason);
  const entry = memberAdminFor(member.username);
  const until = new Date(Date.now() + hours * 3600_000).toISOString();
  if (kind === 'mute') {
    entry.status = 'muted';
    entry.mutedUntil = until;
  } else if (kind === 'temporary') {
    entry.status = 'banned';
    entry.bannedUntil = until;
  } else {
    entry.status = 'kicked';
    entry.bannedUntil = null;
  }
  saveMemberAdmin(entry);
  appendLocalAudit(
    kind === 'mute' ? 'mute' : kind === 'temporary' ? 'temp_ban' : 'kick',
    member.username,
    actor,
  );
  return entry;
}

export function unbanLocalMember(username: string, actor = ''): LocalMemberAdmin {
  const member = requireLocalMember(username);
  const entry = memberAdminFor(member.username);
  entry.status = 'active';
  entry.mutedUntil = null;
  entry.bannedUntil = null;
  saveMemberAdmin(entry);
  appendLocalAudit('unban', member.username, actor);
  return entry;
}

export interface LocalSanctionRow {
  at: string;
  text: string;
  username: string;
  kind: string;
}

// Warnings plus sanctions still in force, newest first, for the log section.
export function localSanctions(): LocalSanctionRow[] {
  const rows: LocalSanctionRow[] = localWarnings().map((w) => ({
    at: w.created_at,
    text: `⚠️ @${w.username}: ${w.reason}`,
    username: w.username,
    kind: 'warning',
  }));
  const now = Date.now();
  for (const entry of allMemberAdmins()) {
    if (entry.status === 'muted' && entry.mutedUntil && new Date(entry.mutedUntil).getTime() > now)
      rows.push({
        at: entry.mutedUntil,
        text: `🔇 mute @${entry.username}`,
        username: entry.username,
        kind: 'mute',
      });
    if (
      entry.status === 'banned' &&
      entry.bannedUntil &&
      new Date(entry.bannedUntil).getTime() > now
    )
      rows.push({
        at: entry.bannedUntil,
        text: `⛔ temporary @${entry.username}`,
        username: entry.username,
        kind: 'temporary',
      });
    if (entry.status === 'kicked')
      rows.push({
        at: entry.bannedUntil ?? '',
        text: `⛔ permanent @${entry.username}`,
        username: entry.username,
        kind: 'permanent',
      });
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

export function activeSanctionsCount(): number {
  const now = Date.now();
  return allMemberAdmins().filter(
    (entry) =>
      entry.status === 'kicked' ||
      (entry.status === 'banned' &&
        !!entry.bannedUntil &&
        new Date(entry.bannedUntil).getTime() > now) ||
      (entry.status === 'muted' &&
        !!entry.mutedUntil &&
        new Date(entry.mutedUntil).getTime() > now),
  ).length;
}

export function requestKickLocal(
  username: string,
  reason: string,
  requestedBy = '',
): LocalKickRequest {
  const member = requireLocalMember(username);
  const text = requireReason(reason);
  const list = localKickRequests();
  if (list.some((r) => r.status === 'pending' && nameKey(r.username) === nameKey(member.username)))
    throw new Error('kick_request_pending');
  const request: LocalKickRequest = {
    id: newId('local-kick'),
    username: member.username,
    requestedBy,
    reason: text,
    status: 'pending',
    note: '',
    created_at: new Date().toISOString(),
  };
  writeList(KICK_REQUESTS_KEY, [request, ...list]);
  appendLocalAudit('request_kick', member.username, requestedBy);
  return request;
}

export function localKickRequests(): LocalKickRequest[] {
  return readList<LocalKickRequest>(KICK_REQUESTS_KEY).filter((r) => r && r.username);
}

export function reviewLocalKickRequest(
  id: string,
  approve: boolean,
  note = '',
  actor = '',
): LocalKickRequest {
  const list = localKickRequests();
  const request = list.find((r) => r.id === id);
  if (!request || request.status !== 'pending') throw new Error('request_not_pending');
  if (!approve && !note.trim()) throw new Error('reason_required');
  // Kick first: if the member is gone the request stays pending to retry.
  if (approve) sanctionLocalMember(request.username, 'permanent', request.reason, actor);
  request.status = approve ? 'approved' : 'rejected';
  request.note = note.trim();
  writeList(KICK_REQUESTS_KEY, list);
  appendLocalAudit(approve ? 'kick_approved' : 'kick_rejected', request.username, actor);
  return request;
}

// Money and titles live in the member's own progress record (the same
// balance the wallet and games read), mirrored into the admin entry.
export function adjustLocalBalance(username: string, delta: number, actor = ''): number {
  const member = requireLocalMember(username);
  if (!Number.isSafeInteger(delta) || delta === 0) throw new Error('invalid_amount');
  const progress = loadProgress(member.id);
  const next = progress.balance + delta;
  if (next < 0) throw new Error('insufficient_funds');
  if (!Number.isSafeInteger(next)) throw new Error('invalid_amount');
  saveProgress(member.id, { ...progress, balance: next });
  appendLocalAudit(delta > 0 ? 'add_money' : 'take_money', member.username, actor);
  return next;
}

export function setLocalMemberTitle(username: string, title: string, actor = ''): LocalMemberAdmin {
  const member = requireLocalMember(username);
  const entry = memberAdminFor(member.username);
  entry.title = title.trim().slice(0, 40);
  saveMemberAdmin(entry);
  const progress = loadProgress(member.id);
  saveProgress(member.id, { ...progress, title: entry.title });
  appendLocalAudit('set_title', member.username, actor);
  return entry;
}

export function setLocalMemberSalary(
  username: string,
  amount: number,
  actor = '',
): LocalMemberAdmin {
  const member = requireLocalMember(username);
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 1_000_000)
    throw new Error('invalid_amount');
  const entry = memberAdminFor(member.username);
  entry.salary = amount;
  saveMemberAdmin(entry);
  appendLocalAudit('set_salary', member.username, actor);
  return entry;
}

export function payLocalSalary(username: string, actor = '', period = isoWeekPeriod()): number {
  const member = requireLocalMember(username);
  const entry = memberAdminFor(member.username);
  if (!entry.salary || entry.salary <= 0) throw new Error('no_salary');
  if (entry.lastPaidPeriod === period) throw new Error('salary_not_due');
  const progress = loadProgress(member.id);
  saveProgress(member.id, { ...progress, balance: progress.balance + entry.salary });
  entry.lastPaidPeriod = period;
  saveMemberAdmin(entry);
  appendLocalAudit('pay_salary', member.username, actor);
  return entry.salary;
}

// Pays everyone whose salary is set and not yet paid this week; returns how
// many were actually paid, so a second press honestly reports zero.
export function payAllLocalSalaries(actor = '', period = isoWeekPeriod()): number {
  let paid = 0;
  for (const account of localAccounts()) {
    const entry = memberAdminFor(account.username);
    if (entry.salary > 0 && entry.lastPaidPeriod !== period) {
      payLocalSalary(account.username, actor, period);
      paid += 1;
    }
  }
  return paid;
}

// Rank requests written by the Ranks page. Older rows have no id/status;
// they are read as pending with a stable id so the president can review them.
export function localRankRequests(): LocalRankRequest[] {
  const raw = readList<Partial<LocalRankRequest> & { at?: string }>(RANK_REQUESTS_KEY);
  return raw
    .filter((r) => r && r.username && r.rank)
    .map((r) => {
      const created = r.created_at ?? r.at ?? new Date(0).toISOString();
      return {
        id: r.id ?? `local-rr-${created}-${nameKey(r.username ?? '')}`,
        username: r.username ?? '',
        rank: r.rank ?? '',
        reason: r.reason ?? '',
        status: r.status ?? 'pending',
        note: r.note ?? '',
        created_at: created,
      } satisfies LocalRankRequest;
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function addLocalRankRequest(
  username: string,
  rankId: string,
  reason: string,
): LocalRankRequest {
  if (!rankId) throw new Error('invalid_rank');
  const text = requireReason(reason);
  const list = localRankRequests();
  if (list.some((r) => r.status === 'pending' && nameKey(r.username) === nameKey(username)))
    throw new Error('request_pending');
  const request: LocalRankRequest = {
    id: newId('local-rr'),
    username: username.trim(),
    rank: rankId,
    reason: text,
    status: 'pending',
    note: '',
    created_at: new Date().toISOString(),
  };
  writeList(RANK_REQUESTS_KEY, [request, ...list]);
  return request;
}

export function reviewLocalRankRequest(
  id: string,
  approve: boolean,
  note = '',
  actor = '',
): LocalRankRequest {
  const list = localRankRequests();
  const request = list.find((r) => r.id === id);
  if (!request || request.status !== 'pending') throw new Error('request_not_pending');
  if (!approve && !note.trim()) throw new Error('reason_required');
  request.status = approve ? 'approved' : 'rejected';
  request.note = note.trim();
  writeList(RANK_REQUESTS_KEY, list);
  if (approve) setLocalRank(request.username, request.rank);
  appendLocalAudit(approve ? 'rank_approved' : 'rank_rejected', request.username, actor);
  return request;
}

export function localReports(): LocalReport[] {
  return readList<LocalReport>(REPORTS_KEY)
    .filter((r) => r && r.description)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function addLocalReport(input: {
  reporter?: string;
  reported?: string;
  category: string;
  description: string;
}): LocalReport {
  const report: LocalReport = {
    id: newId('local-report'),
    reporter: (input.reporter ?? '').trim(),
    reported: (input.reported ?? '').trim(),
    category: input.category,
    description: input.description.trim().slice(0, 2000),
    status: 'new',
    created_at: new Date().toISOString(),
  };
  writeList(REPORTS_KEY, [report, ...localReports()]);
  return report;
}

export function setLocalReportStatus(id: string, status: string, actor = ''): LocalReport {
  const list = localReports();
  const report = list.find((r) => r.id === id);
  if (!report) throw new Error('user_not_found');
  report.status = status;
  writeList(REPORTS_KEY, list);
  appendLocalAudit('report_status', report.reported || report.id, actor);
  return report;
}

// Support contacts kept on this device; starts empty, the president adds
// the real ones from the panel. Shape matches the support_contacts rows so
// the Support page can list both together.
export function localContacts(): Contact[] {
  return readList<Contact>(CONTACTS_KEY).filter((c) => c && c.id);
}

export function saveLocalContact(input: Partial<Contact>, actor = ''): Contact {
  const url = (input.url ?? '').trim();
  if (url && !/^https:\/\//i.test(url)) throw new Error('invalid_url');
  const contact: Contact = {
    id: input.id && input.id.startsWith('local-contact-') ? input.id : newId('local-contact'),
    key: input.key ?? '',
    label_ar: (input.label_ar ?? '').trim().slice(0, 60),
    label_en: (input.label_en ?? '').trim().slice(0, 60),
    kind: input.kind === 'phone' ? 'phone' : 'username',
    value: (input.value ?? '').trim().slice(0, 120),
    url: url || null,
  };
  if (!contact.label_ar && !contact.label_en && !contact.value) throw new Error('reason_required');
  const list = localContacts();
  const index = list.findIndex((c) => c.id === contact.id);
  if (index >= 0) list[index] = contact;
  else list.push(contact);
  writeList(CONTACTS_KEY, list);
  appendLocalAudit('save_contact', contact.label_en || contact.label_ar || contact.value, actor);
  return contact;
}

export function archivedGuildSlugs(): string[] {
  return readList<string>(ARCHIVED_GUILDS_KEY).filter((s) => typeof s === 'string');
}

export function isGuildArchived(slug: string): boolean {
  return archivedGuildSlugs().includes(slug);
}

export function setGuildArchived(slug: string, archived: boolean, actor = ''): string[] {
  const next = archived
    ? [...new Set([...archivedGuildSlugs(), slug])]
    : archivedGuildSlugs().filter((s) => s !== slug);
  writeList(ARCHIVED_GUILDS_KEY, next);
  appendLocalAudit(archived ? 'archive_guild' : 'unarchive_guild', slug, actor);
  return next;
}

// Branches this member helps run on this device (for scoping the panel).
export function branchSlugsFor(username: string): string[] {
  const key = nameKey(username);
  return Object.entries(readMap<string[]>(BRANCH_ADMINS_KEY))
    .filter(([, list]) => Array.isArray(list) && list.some((n) => nameKey(n) === key))
    .map(([slug]) => slug);
}
