// Members can join with just a name and password. Without a real email the
// account gets a random internal one, never made from the name: the name
// can change, and the old one must not keep opening the account.
export function randomInternalEmail(): string {
  return `${crypto.randomUUID()}@alpha-kingdom.app`;
}

// Login by name goes through the server alias for the current username
// only. No alias means that name is not registered (anymore).
export function loginEmailFor(identifier: string, alias: unknown): string | null {
  const value = identifier.trim();
  if (value.includes('@')) return value.toLowerCase();
  return typeof alias === 'string' && alias ? alias : null;
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
