// Local progress for tasks/achievements/shop. Syncs to the database when it
// is ready; until then everything still works on the device.
export interface Progress {
  balance: number;
  claimedTasks: string[];
  claimedAchievements: string[];
  owned: string[];
  title: string;
}

const KEY = (uid: string) => `ak-progress-${uid}`;

export function loadProgress(uid: string): Progress {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(uid)) ?? 'null') as Partial<Progress> | null;
    if (raw) {
      return {
        balance: raw.balance ?? 100,
        claimedTasks: raw.claimedTasks ?? [],
        claimedAchievements: raw.claimedAchievements ?? [],
        owned: raw.owned ?? [],
        title: raw.title ?? '',
      };
    }
  } catch { /* fresh */ }
  // share the casino balance when there is one
  try {
    const games = JSON.parse(localStorage.getItem(`ak-games-${uid}`) ?? 'null') as { balance?: number } | null;
    if (games?.balance !== undefined)
      return { balance: games.balance, claimedTasks: [], claimedAchievements: [], owned: [], title: '' };
  } catch { /* ignore */ }
  return { balance: 100, claimedTasks: [], claimedAchievements: [], owned: [], title: '' };
}

export function saveProgress(uid: string, progress: Progress) {
  try {
    localStorage.setItem(KEY(uid), JSON.stringify(progress));
    const games = JSON.parse(localStorage.getItem(`ak-games-${uid}`) ?? '{"history":[]}') as object;
    localStorage.setItem(`ak-games-${uid}`, JSON.stringify({ ...games, balance: progress.balance }));
  } catch { /* private mode */ }
}
