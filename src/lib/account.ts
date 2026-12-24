import { normalizeUsername } from './username';

// Members can join with just a name and password. When no email is given we
// derive a stable internal one from the name, so login by name always works.
export function internalEmail(username: string): string {
  const name = normalizeUsername(username).toLowerCase();
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < name.length; i++) {
    const ch = name.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hash = (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
  return `member-${hash}@alpha-kingdom.app`;
}

// Login accepts a username or a real email.
export function loginEmail(identifier: string): string {
  const value = identifier.trim();
  return value.includes('@') ? value.toLowerCase() : internalEmail(value);
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
