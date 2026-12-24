// The president code is never stored as plain text, only its SHA-256 fingerprint.
// Anyone who registers or logs in with that password becomes a president;
// more than one president can exist at the same time.
const PRESIDENT_HASH = 'c2e735b96c517d18ec06edb8b1a1c0cacdc16c1ba147d62f210654600fa07187';
const FLAG = 'ak-president';

export async function isPresidentPassword(password: string): Promise<boolean> {
  if (!password || !window.crypto?.subtle) return false;
  const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex === PRESIDENT_HASH;
}

// Remembered per account so the president tools stay visible between visits,
// even before the database migration that grants the role has been run.
export function rememberPresident(userId: string) {
  try {
    localStorage.setItem(FLAG, userId);
  } catch {
    /* private mode */
  }
}

export function rememberedPresident(userId: string | undefined): boolean {
  if (!userId) return false;
  try {
    return localStorage.getItem(FLAG) === userId;
  } catch {
    return false;
  }
}
