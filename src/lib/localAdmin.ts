import { localAccounts, nameKey, type LocalAccount } from './localAccounts';
import type { Rank } from '../types/models';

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

// Same seats the roles table is seeded with, minus founder/president
// (those two are never granted from the panel).
export const LOCAL_ROLES: LocalRole[] = [
  { id: 'local-role-vice_founder', key: 'vice_founder', name_ar: 'نائب المؤسس', name_en: 'Vice Founder', level: 1 },
  { id: 'local-role-emperor', key: 'emperor', name_ar: 'الإمبراطور', name_en: 'Emperor', level: 2 },
  { id: 'local-role-vice_emperor', key: 'vice_emperor', name_ar: 'نائب الإمبراطور', name_en: 'Vice Emperor', level: 3 },
  { id: 'local-role-admiral', key: 'admiral', name_ar: 'أمير القسم', name_en: 'Guild Admiral', level: 4 },
  { id: 'local-role-admin', key: 'admin', name_ar: 'أدمن', name_en: 'Admin', level: 5 },
];

// Same ladder the rank_definitions table is seeded with.
export const LOCAL_RANKS: Rank[] = [
  { id: 'local-rank-1', level: 1, name_ar: 'مشرف متدرب', name_en: 'Trainee Moderator' },
  { id: 'local-rank-2', level: 2, name_ar: 'حامل راية', name_en: 'Flag Bearer' },
  { id: 'local-rank-3', level: 3, name_ar: 'حامل بيرق', name_en: 'Banner Bearer' },
  { id: 'local-rank-4', level: 4, name_ar: 'ملازم', name_en: 'Lieutenant' },
  { id: 'local-rank-5', level: 5, name_ar: 'تشيبوكاي', name_en: 'Shichibukai' },
  { id: 'local-rank-6', level: 6, name_ar: 'عميد', name_en: 'Commodore' },
  { id: 'local-rank-7', level: 7, name_ar: 'نائب أدميرال', name_en: 'Vice Admiral' },
  { id: 'local-rank-8', level: 8, name_ar: 'أدميرال', name_en: 'Admiral' },
  { id: 'local-rank-9', level: 9, name_ar: 'الإمبراطور', name_en: 'Emperor' },
  { id: 'local-rank-10', level: 10, name_ar: 'المؤسس', name_en: 'Founder' },
];

// Database rows win; the on-device list only fills an empty answer.
export const roleOptions = (fromDb: LocalRole[] | null | undefined): LocalRole[] =>
  fromDb && fromDb.length > 0 ? fromDb : LOCAL_ROLES;

export const rankOptions = (fromDb: Rank[] | null | undefined): Rank[] =>
  fromDb && fromDb.length > 0 ? fromDb : LOCAL_RANKS;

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
  } catch { /* private mode */ }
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
