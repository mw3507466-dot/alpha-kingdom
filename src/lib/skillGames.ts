// Skill games: the better you play, the more virtual points you earn.
import { cairoDay } from './daily';

export type SkillGameKey =
  | 'penalty'
  | 'target'
  | 'memory'
  | 'reaction'
  | 'dodge'
  | 'math'
  | 'sequence'
  | 'typing';

export const SKILL_GAMES: SkillGameKey[] = [
  'penalty',
  'target',
  'memory',
  'reaction',
  'dodge',
  'math',
  'sequence',
  'typing',
];
export const SKILL_DAILY_CAP = 500;
export const SKILL_REWARDED_ATTEMPTS = 8;
export const SKILL_MAX_REWARD = 60;

export interface SkillRecord {
  game: SkillGameKey;
  score: number;
  reward: number;
  at: string;
}

export interface SkillStats {
  date: string;
  earnedToday: number;
  attemptsToday: Partial<Record<SkillGameKey, number>>;
  best: Partial<Record<SkillGameKey, number>>;
  records: SkillRecord[];
}

export const emptySkillStats = (date = todayKey()): SkillStats => ({
  date,
  earnedToday: 0,
  attemptsToday: {},
  best: {},
  records: [],
});

// The skill day rolls over at Cairo midnight, same as the daily streak,
// whatever timezone the phone is in.
export function todayKey(now = new Date()): string {
  return cairoDay(now);
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

// A shot scores when it beats the keeper without flying over or rolling in.
export function penaltyShot(
  zone: number,
  keeper: number,
  power: number,
): 'goal' | 'saved' | 'over' | 'weak' {
  const p = clamp(power, 0, 100);
  if (p > 94) return 'over';
  if (p < 18) return 'weak';
  return zone === keeper ? 'saved' : 'goal';
}

export function penaltyReward(goals: number, sweetShots: number): number {
  return clamp(
    Math.round(clamp(goals, 0, 5) * 9 + clamp(sweetShots, 0, 5) * 3),
    0,
    SKILL_MAX_REWARD,
  );
}

export function targetReward(hits: number, bestCombo: number, misses: number): number {
  const raw = clamp(hits, 0, 40) * 2 + clamp(bestCombo, 0, 20) - clamp(misses, 0, 30);
  return clamp(Math.round(raw), 0, SKILL_MAX_REWARD);
}

// Memory score is points, so a higher number is always the better run.
export function memoryScore(moves: number, seconds: number, pairs = 6): number {
  return clamp(
    Math.round(pairs * 160 - Math.max(0, moves - pairs) * 35 - Math.max(0, seconds - 12) * 4),
    0,
    960,
  );
}

export function memoryReward(moves: number, seconds: number): number {
  return clamp(Math.round(memoryScore(moves, seconds) / 18), 0, SKILL_MAX_REWARD);
}

// Reaction score is points too; the screen still shows the raw milliseconds.
export function reactionScore(bestMs: number, averageMs: number): number {
  const best = clamp(bestMs, 120, 1500);
  const average = clamp(averageMs, 120, 1800);
  return clamp(Math.round(900 - (best - 180) * 1.4 - Math.max(0, average - best) * 0.7), 0, 900);
}

export function reactionReward(bestMs: number, averageMs: number): number {
  if (bestMs >= 900) return 0;
  return clamp(Math.round(reactionScore(bestMs, averageMs) / 16), 0, SKILL_MAX_REWARD);
}

export function dodgeReward(seconds: number, crowns: number): number {
  return clamp(
    Math.round(clamp(seconds, 0, 45) * 1.1 + clamp(crowns, 0, 20) * 2),
    0,
    SKILL_MAX_REWARD,
  );
}

// Eight rewarded tries per game a day, and no more than the daily cap in
// total. Extra tries still count as practice and can beat your best score.
export function finishSkillRun(
  stats: SkillStats,
  game: SkillGameKey,
  score: number,
  rawReward: number,
  now = new Date(),
): { stats: SkillStats; reward: number; capped: boolean } {
  const date = todayKey(now);
  const base = stats.date === date ? stats : { ...stats, date, earnedToday: 0, attemptsToday: {} };
  const fresh = {
    ...base,
    earnedToday: clamp(Math.floor(base.earnedToday), 0, SKILL_DAILY_CAP),
    attemptsToday: base.attemptsToday ?? {},
    best: base.best ?? {},
    records: Array.isArray(base.records) ? base.records : [],
  };
  const attempts = Math.max(0, Math.floor(fresh.attemptsToday[game] ?? 0));
  const wanted =
    attempts < SKILL_REWARDED_ATTEMPTS ? clamp(Math.round(rawReward), 0, SKILL_MAX_REWARD) : 0;
  const reward = Math.min(wanted, Math.max(0, SKILL_DAILY_CAP - fresh.earnedToday));
  const record: SkillRecord = {
    game,
    score: Math.max(0, Math.round(score)),
    reward,
    at: now.toISOString(),
  };
  return {
    reward,
    capped: reward < wanted || (wanted === 0 && rawReward > 0),
    stats: {
      ...fresh,
      earnedToday: fresh.earnedToday + reward,
      attemptsToday: { ...fresh.attemptsToday, [game]: attempts + 1 },
      best: { ...fresh.best, [game]: Math.max(fresh.best[game] ?? 0, record.score) },
      records: [record, ...fresh.records].slice(0, 30),
    },
  };
}

// Math sprint: right answers pay, wrong ones and slow answers cost.
export function mathReward(correct: number, wrong: number, seconds: number): number {
  const raw = clamp(correct, 0, 30) * 4 - clamp(wrong, 0, 30) * 2 - Math.max(0, seconds - 30);
  return clamp(Math.round(raw), 0, SKILL_MAX_REWARD);
}

// Colour sequence: every level you repeat cleanly is worth more.
export function sequenceReward(level: number, mistakes: number): number {
  const raw = clamp(level, 0, 12) * 6 - clamp(mistakes, 0, 5) * 4;
  return clamp(Math.round(raw), 0, SKILL_MAX_REWARD);
}

// Typing: finished words pay, typos cost, speed adds a little.
export function typingReward(words: number, typos: number, seconds: number): number {
  const speed = seconds > 0 ? clamp(words, 0, 20) / seconds : 0;
  const raw = clamp(words, 0, 20) * 3 - clamp(typos, 0, 40) + speed * 10;
  return clamp(Math.round(raw), 0, SKILL_MAX_REWARD);
}
