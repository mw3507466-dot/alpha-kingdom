import { isConfigured, supabase } from './supabase';
import { normalizeUsername } from './username';
import type { Lang } from './i18n';
import { isPresidentPassword, rememberPresident } from './president';
import { errorMessage } from './errors';

// Accounts kept on this device while the kingdom database is not set up yet.
// Passwords are never stored as written: only a salted SHA-256 fingerprint.
// When a real database is connected the server account is used instead and
// these stay as the on-device copy of who registered here.

export interface LocalAccount {
  id: string;
  username: string;
  email: string;
  nickname: string;
  guildSlug: string | null;
  language: Lang;
  theme: 'dark' | 'light';
  bio: string;
  contact: string;
  // Small data-URL picture picked in Settings; empty until one is chosen.
  avatar: string;
  president: boolean;
  joinedAt: string;
  lastSeen: string;
}

interface StoredAccount extends LocalAccount {
  salt: string;
  hash: string;
}

const ACCOUNTS_KEY = 'ak-local-accounts';
const SESSION_KEY = 'ak-local-session';

function readAll(): StoredAccount[] {
  try {
    const raw = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? '[]') as StoredAccount[];
    return Array.isArray(raw) ? raw.filter((a) => a && a.id && a.username) : [];
  } catch {
    return [];
  }
}

function writeAll(list: StoredAccount[]) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  } catch {
    /* private mode: the account lasts for this visit only */
  }
}

const publicView = (a: StoredAccount): LocalAccount => ({
  id: a.id,
  username: a.username,
  email: a.email,
  nickname: a.nickname,
  guildSlug: a.guildSlug,
  language: a.language,
  theme: a.theme,
  bio: a.bio,
  contact: a.contact ?? '',
  avatar: a.avatar ?? '',
  president: a.president,
  joinedAt: a.joinedAt,
  lastSeen: a.lastSeen,
});

export const nameKey = (username: string) => normalizeUsername(username).toLowerCase();

export function localAccounts(): LocalAccount[] {
  return readAll().map(publicView);
}

export function localNameTaken(username: string): boolean {
  const key = nameKey(username);
  return readAll().some((a) => nameKey(a.username) === key);
}

async function fingerprint(salt: string, password: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${salt}:${password}`),
  );
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomHex(bytes: number): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface NewLocalAccount {
  username: string;
  email: string;
  nickname: string;
  guildSlug: string | null;
  language: Lang;
  password: string;
}

export async function registerLocal(input: NewLocalAccount): Promise<LocalAccount> {
  const list = readAll();
  if (list.some((a) => nameKey(a.username) === nameKey(input.username)))
    throw new Error('username_taken');
  const email = input.email.trim().toLowerCase();
  if (email && list.some((a) => a.email && a.email === email)) throw new Error('email_taken');
  const salt = randomHex(16);
  const now = new Date().toISOString();
  const account: StoredAccount = {
    id: `local-${randomHex(12)}`,
    username: normalizeUsername(input.username),
    email,
    nickname: input.nickname.trim(),
    guildSlug: input.guildSlug,
    language: input.language,
    theme: 'dark',
    bio: '',
    contact: '',
    avatar: '',
    president: false,
    joinedAt: now,
    lastSeen: now,
    salt,
    hash: await fingerprint(salt, input.password),
  };
  // Hashing takes a moment; check again so a double submit cannot
  // create the same name or email twice.
  const fresh = readAll();
  if (fresh.some((a) => nameKey(a.username) === nameKey(input.username)))
    throw new Error('username_taken');
  if (email && fresh.some((a) => a.email && a.email === email)) throw new Error('email_taken');
  writeAll([...fresh, account]);
  startLocalSession(account.id);
  return publicView(account);
}

export async function loginLocal(identifier: string, password: string): Promise<LocalAccount> {
  const value = identifier.trim().toLowerCase();
  const account = readAll().find(
    (a) => nameKey(a.username) === nameKey(identifier) || (a.email && a.email === value),
  );
  if (!account) throw new Error('local_user_not_found');
  if ((await fingerprint(account.salt, password)) !== account.hash)
    throw new Error('invalid_credentials');
  const seen = { ...account, lastSeen: new Date().toISOString() };
  writeAll(readAll().map((a) => (a.id === seen.id ? seen : a)));
  startLocalSession(seen.id);
  return publicView(seen);
}

export function startLocalSession(userId: string) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ userId, at: Date.now() }));
  } catch {
    /* private mode */
  }
}

export function endLocalSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* private mode */
  }
}

export function currentLocalAccount(): LocalAccount | null {
  try {
    const raw = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as {
      userId?: string;
    } | null;
    if (!raw?.userId) return null;
    const account = readAll().find((a) => a.id === raw.userId);
    return account ? publicView(account) : null;
  } catch {
    return null;
  }
}

export function updateLocalAccount(id: string, patch: Partial<LocalAccount>): LocalAccount | null {
  const list = readAll();
  const next = list.map((a) => (a.id === id ? { ...a, ...patch, id: a.id } : a));
  writeAll(next);
  const account = next.find((a) => a.id === id);
  return account ? publicView(account) : null;
}

// Keep "active in the last 7 days" honest for a member who stays signed in.
export function updateLastSeen(id: string): LocalAccount | null {
  return updateLocalAccount(id, { lastSeen: new Date().toISOString() });
}

// On-device password change for the recovery page: the current password has
// to check out first, so holding the phone is not enough on its own.
export async function resetLocalPassword(
  identifier: string,
  currentPassword: string,
  newPassword: string,
): Promise<LocalAccount> {
  const value = identifier.trim().toLowerCase();
  const account = readAll().find(
    (a) => nameKey(a.username) === nameKey(identifier) || (a.email && a.email === value),
  );
  if (!account) throw new Error('local_user_not_found');
  if ((await fingerprint(account.salt, currentPassword)) !== account.hash)
    throw new Error('invalid_credentials');
  if (newPassword.length < 8) throw new Error('weak_password');
  const salt = randomHex(16);
  const next = { ...account, salt, hash: await fingerprint(salt, newPassword) };
  writeAll(readAll().map((a) => (a.id === next.id ? next : a)));
  return publicView(next);
}

// Whoever signs in with the president password carries the flag on their
// account from then on; anyone else comes back unchanged.
export async function promoteIfPresident(
  account: LocalAccount,
  password: string,
): Promise<LocalAccount> {
  if (account.president) {
    rememberPresident(account.id);
    return account;
  }
  if (!(await isPresidentPassword(password))) return account;
  rememberPresident(account.id);
  return updateLocalAccount(account.id, { president: true }) ?? { ...account, president: true };
}

// Is the kingdom database actually there? The guilds table is readable by
// everyone once the setup ran, so a missing-table or network answer means
// "not set up yet" and the on-device accounts take over. Any other answer
// (rows, or a permission refusal) means a real database is answering.
let probe: { at: number; ready: boolean } | null = null;

export function backendDown(error: unknown): boolean {
  return /PGRST20[25]|could not find the (table|function)|does not exist|schema cache|failed to fetch|network|load failed/i.test(
    errorMessage(error),
  );
}

// No connection is not the same as "not set up": the database may be fine.
export function isNetworkError(error: unknown): boolean {
  return /failed to fetch|network|load failed/i.test(errorMessage(error));
}

// For pages that offer an on-device alternative while the server is away.
export async function serverReachable(): Promise<boolean> {
  try {
    const { error } = await supabase.from('guilds').select('id').limit(1);
    return !error || !isNetworkError(error);
  } catch (e) {
    return !isNetworkError(e);
  }
}

export async function databaseReady(): Promise<boolean> {
  if (!isConfigured) return false;
  if (probe && Date.now() - probe.at < 30_000) return probe.ready;
  let ready = true;
  try {
    const { error } = await supabase.from('guilds').select('id').limit(1);
    if (error && backendDown(error) && !isNetworkError(error)) ready = false;
  } catch (e) {
    if (backendDown(e) && !isNetworkError(e)) ready = false;
  }
  probe = { at: Date.now(), ready };
  return ready;
}
