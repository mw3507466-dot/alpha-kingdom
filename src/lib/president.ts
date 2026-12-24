// Only the SHA-256 fingerprint of the president password lives here.
// Whoever registers/logs in with it becomes a president (can be several).
const PRESIDENT_HASH = 'c2e735b96c517d18ec06edb8b1a1c0cacdc16c1ba147d62f210654600fa07187';
const FLAG = 'ak-president';

export async function isPresidentPassword(password: string): Promise<boolean> {
  if (!password || !window.crypto?.subtle) return false;
  const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex === PRESIDENT_HASH;
}

// remembered per account, so the tools stay visible between visits
export function rememberPresident(userId: string) {
  try {
    localStorage.setItem(FLAG, JSON.stringify({ userId, at: Date.now() }));
  } catch {
    /* private mode */
  }
}

export function rememberedPresident(userId: string | undefined): boolean {
  if (!userId) return false;
  try {
    const raw = localStorage.getItem(FLAG);
    if (!raw) return false;
    if (raw === userId) return true; // old plain format
    const saved = JSON.parse(raw) as { userId?: string; at?: number };
    return saved.userId === userId && Date.now() - (saved.at ?? 0) < 7 * 24 * 3600 * 1000;
  } catch {
    return false;
  }
}
