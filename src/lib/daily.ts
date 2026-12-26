// Daily login streak and the weekly balance halving. Days are counted on
// Cairo time, and everything is kept on the device until the kingdom
// database is connected; the pure functions below are what a server
// version would run with the same numbers.
import { loadProgress, saveProgress } from './progress';

export const STREAK_REWARDS = [10, 15, 20, 25, 30, 40, 75];
export const MAX_SHIELDS = 2;
export const HALVING_FLOOR = 1000;

export interface DailyState {
  streak: number;
  lastClaim: string | null; // Cairo day, YYYY-MM-DD
  shields: number;
  halvingWeek: string | null; // Monday of the week the halving last ran
}

export const emptyDaily = (): DailyState => ({
  streak: 0,
  lastClaim: null,
  shields: 0,
  halvingWeek: null,
});

const KEY = (uid: string) => `ak-daily-${uid}`;

export function loadDaily(uid: string): DailyState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(uid)) ?? 'null') as Partial<DailyState> | null;
    if (raw)
      return {
        streak: Number.isFinite(raw.streak) ? Math.max(0, Math.floor(raw.streak ?? 0)) : 0,
        lastClaim: typeof raw.lastClaim === 'string' ? raw.lastClaim : null,
        shields: Number.isFinite(raw.shields)
          ? Math.min(Math.max(Math.floor(raw.shields ?? 0), 0), MAX_SHIELDS)
          : 0,
        halvingWeek: typeof raw.halvingWeek === 'string' ? raw.halvingWeek : null,
      };
  } catch {
    /* fresh */
  }
  return emptyDaily();
}

export function saveDaily(uid: string, state: DailyState) {
  try {
    localStorage.setItem(KEY(uid), JSON.stringify(state));
  } catch {
    /* private mode */
  }
}

// The calendar day in Cairo, whatever timezone the phone is in.
export function cairoDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

const asUtc = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

export const dayDiff = (from: string, to: string) =>
  Math.round((asUtc(to) - asUtc(from)) / 86_400_000);

export function addDays(day: string, count: number): string {
  return new Date(asUtc(day) + count * 86_400_000).toISOString().slice(0, 10);
}

// Monday of the week a Cairo day belongs to.
export function mondayOf(day: string): string {
  const dow = new Date(asUtc(day)).getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
}

export const streakReward = (streak: number) =>
  STREAK_REWARDS[(Math.max(streak, 1) - 1) % STREAK_REWARDS.length];

export interface ClaimResult {
  state: DailyState;
  reward: number;
  alreadyClaimed: boolean;
  restarted: boolean;
  shieldUsed: boolean;
  shieldEarned: boolean;
}

// One claim per Cairo day. A missed day restarts the streak, unless a
// shield covers exactly that one missed day. Every seventh day in a row
// earns a shield, up to two held.
export function claimStreak(state: DailyState, today: string): ClaimResult {
  if (state.lastClaim === today)
    return {
      state,
      reward: 0,
      alreadyClaimed: true,
      restarted: false,
      shieldUsed: false,
      shieldEarned: false,
    };
  const gap = state.lastClaim ? dayDiff(state.lastClaim, today) : null;
  // A last claim in the future (clock moved back) must not pay again.
  if (gap !== null && (!Number.isFinite(gap) || gap < 0))
    return {
      state,
      reward: 0,
      alreadyClaimed: true,
      restarted: false,
      shieldUsed: false,
      shieldEarned: false,
    };
  let streak = 1;
  let shields = state.shields;
  let restarted = state.streak > 0;
  let shieldUsed = false;
  if (gap === 1) {
    streak = state.streak + 1;
    restarted = false;
  } else if (gap === 2 && shields > 0) {
    streak = state.streak + 1;
    shields -= 1;
    shieldUsed = true;
    restarted = false;
  }
  let shieldEarned = false;
  if (streak % 7 === 0 && shields < MAX_SHIELDS) {
    shields += 1;
    shieldEarned = true;
  }
  return {
    state: { ...state, streak, shields, lastClaim: today },
    reward: streakReward(streak),
    alreadyClaimed: false,
    restarted,
    shieldUsed,
    shieldEarned,
  };
}

// Only what sits above the floor is halved, so smaller balances and new
// members are never touched.
export function halvedBalance(balance: number): number {
  if (balance <= HALVING_FLOOR) return balance;
  return HALVING_FLOOR + Math.floor((balance - HALVING_FLOOR) / 2);
}

export interface HalvingResult {
  state: DailyState;
  balance: number;
  applied: boolean; // points were taken and the week is now used up
  changed: boolean; // points were actually taken
}

// Runs once per week, from Monday onward. The week is only used up when
// points are actually taken: a balance at or under the floor keeps its
// halving pending, so climbing above the floor later that same week still
// gets halved on the next visit instead of slipping through.
export function applyHalving(state: DailyState, balance: number, today: string): HalvingResult {
  const week = mondayOf(today);
  if (state.halvingWeek === week) return { state, balance, applied: false, changed: false };
  const next = halvedBalance(balance);
  if (next === balance) return { state, balance, applied: false, changed: false };
  return {
    state: { ...state, halvingWeek: week },
    balance: next,
    applied: true,
    changed: true,
  };
}

// Days until the next Monday halving, for the countdown line.
export function daysToHalving(state: DailyState, today: string): number {
  const week = mondayOf(today);
  const next = state.halvingWeek === week ? addDays(week, 7) : week;
  return Math.max(dayDiff(today, next), 0);
}

// Claim today's reward into the same balance the games and wallet use.
export function claimDailyReward(uid: string, today = cairoDay()): ClaimResult {
  const result = claimStreak(loadDaily(uid), today);
  if (!result.alreadyClaimed) {
    saveDaily(uid, result.state);
    const progress = loadProgress(uid);
    saveProgress(uid, { ...progress, balance: progress.balance + result.reward });
  }
  return result;
}

// Weekly halving against the stored balance; returns the notice numbers
// when points were taken so the page can say old -> new.
export function runWeeklyHalving(
  uid: string,
  today = cairoDay(),
): { state: DailyState; before: number; after: number; changed: boolean } {
  const progress = loadProgress(uid);
  const result = applyHalving(loadDaily(uid), progress.balance, today);
  if (result.applied) {
    saveDaily(uid, result.state);
    if (result.changed) saveProgress(uid, { ...progress, balance: result.balance });
  }
  return {
    state: result.state,
    before: progress.balance,
    after: result.balance,
    changed: result.changed,
  };
}
