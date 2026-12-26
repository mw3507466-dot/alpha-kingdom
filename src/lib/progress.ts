// Local progress for tasks/achievements/shop. Syncs to the database when it
// is ready; until then everything still works on the device.
//
// The balance lives in two stores: ak-progress (shop/rewards/daily/wallet)
// and ak-games (casino history and skill stats). They must never drift
// apart, so the games balance is the one everyone reads, and every write
// below updates both stores while keeping the other fields untouched.
export interface Progress {
  balance: number;
  claimedTasks: string[];
  claimedAchievements: string[];
  owned: string[];
  title: string;
}

const KEY = (uid: string) => `ak-progress-${uid}`;
const GAMES_KEY = (uid: string) => `ak-games-${uid}`;

const finiteBalance = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : null;

function readJson(key: string): Record<string, unknown> | null {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null') as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

export function loadProgress(uid: string): Progress {
  const raw = readJson(KEY(uid));
  const games = readJson(GAMES_KEY(uid));
  // Games write their balance on every round, so when it is there it is the
  // freshest one; a stale progress snapshot must not resurrect old points.
  const balance = finiteBalance(games?.balance) ?? finiteBalance(raw?.balance) ?? 200;
  return {
    balance,
    claimedTasks: stringList(raw?.claimedTasks),
    claimedAchievements: stringList(raw?.claimedAchievements),
    owned: stringList(raw?.owned),
    title: typeof raw?.title === 'string' ? raw.title : '',
  };
}

export function saveProgress(uid: string, progress: Progress) {
  // A broken balance must not wipe the stored one.
  const balance = finiteBalance(progress.balance) ?? loadProgress(uid).balance;
  try {
    localStorage.setItem(KEY(uid), JSON.stringify({ ...progress, balance }));
  } catch {
    /* private mode */
  }
  try {
    // Keep history, skill stats, the refill date and anything else the
    // games store holds; only the balance moves with progress.
    const games = readJson(GAMES_KEY(uid)) ?? { history: [] };
    localStorage.setItem(GAMES_KEY(uid), JSON.stringify({ ...games, balance }));
  } catch {
    /* private mode */
  }
}
