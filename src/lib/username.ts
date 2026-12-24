// Usernames are the names people actually use: Arabic or English letters,
// numbers, spaces, dots, dashes and underscores, 2-32 characters.
// A name made only of symbols/spaces is not a name.
export function normalizeUsername(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function isValidUsername(value: string): boolean {
  const name = normalizeUsername(value);
  if (name.length < 2 || name.length > 32) return false;
  if (!/^[\p{L}\p{M}\p{N} ._-]+$/u.test(name)) return false;
  return /[\p{L}\p{N}]/u.test(name);
}
