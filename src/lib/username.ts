// Usernames are people's real group names, decorations and all
// (『 ♛ 』, emoji, flags). Only empty names / control chars are refused.
export function normalizeUsername(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function isValidUsername(value: string): boolean {
  const name = normalizeUsername(value);
  const length = [...name].length;
  if (length < 2 || length > 40) return false;
  // '@' would make login treat the name as an email address.
  if (name.includes('@')) return false;
  // No control characters (including bidi overrides that can fake names).
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/u.test(name)) return false;
  return true;
}
