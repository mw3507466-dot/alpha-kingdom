import { describe, expect, it } from 'vitest';
import {
  applyHalving,
  cairoDay,
  claimStreak,
  daysToHalving,
  emptyDaily,
  halvedBalance,
  mondayOf,
  streakReward,
  type DailyState,
} from '../../src/lib/daily';
import { WHEEL_ODDS, skillWinTier, spinWheel, wheelArcs, winTier } from '../../src/lib/games';

const state = (patch: Partial<DailyState>): DailyState => ({ ...emptyDaily(), ...patch });

describe('wheel odds', () => {
  it('weights are 65/26/4/3/2 and arcs match them', () => {
    expect(WHEEL_ODDS.map((o) => [o.mult, o.weight])).toEqual([
      [0, 65],
      [2, 26],
      [3, 4],
      [5, 3],
      [10, 2],
    ]);
    expect(WHEEL_ODDS.reduce((sum, o) => sum + o.weight, 0)).toBe(100);
    // Members win 35% of spins.
    expect(WHEEL_ODDS.filter((o) => o.mult > 0).reduce((sum, o) => sum + o.weight, 0)).toBe(35);
    const arcs = wheelArcs();
    expect(arcs[0].end - arcs[0].start).toBeCloseTo(234);
    expect(arcs[4].end).toBeCloseTo(360);
    // Average return stays just under the bet.
    const ev = WHEEL_ODDS.reduce((sum, o) => sum + (o.mult * o.weight) / 100, 0);
    expect(ev).toBeCloseTo(0.99);
  });

  it('weighted rolls land in the right multiplier at the boundaries', () => {
    const at = (roll: number) => spinWheel(() => roll).mult;
    expect(at(0)).toBe(0);
    expect(at(0.6499)).toBe(0);
    expect(at(0.65)).toBe(2);
    expect(at(0.9099)).toBe(2);
    expect(at(0.91)).toBe(3);
    expect(at(0.9499)).toBe(3);
    expect(at(0.95)).toBe(5);
    expect(at(0.9799)).toBe(5);
    expect(at(0.98)).toBe(10);
    expect(at(0.9999)).toBe(10);
  });

  it('landing angle stays inside the winning arc', () => {
    for (const roll of [0.1, 0.8, 0.9, 0.95, 0.99]) {
      const spin = spinWheel(() => roll);
      const arc = wheelArcs().find((a) => a.mult === spin.mult)!;
      expect(spin.angle).toBeGreaterThanOrEqual(arc.start);
      expect(spin.angle).toBeLessThanOrEqual(arc.end);
    }
  });
});

describe('daily streak', () => {
  it('pays the 7-day cycle then repeats while the streak grows', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 14, 15].map(streakReward)).toEqual([
      10, 15, 20, 25, 30, 40, 75, 10, 75, 10,
    ]);
  });

  it('claims once a day and grows on consecutive days', () => {
    const first = claimStreak(emptyDaily(), '2026-12-24');
    expect(first.reward).toBe(10);
    expect(first.state.streak).toBe(1);
    const again = claimStreak(first.state, '2026-12-24');
    expect(again.alreadyClaimed).toBe(true);
    expect(again.reward).toBe(0);
    const next = claimStreak(first.state, '2026-12-25');
    expect(next.state.streak).toBe(2);
    expect(next.reward).toBe(15);
  });

  it('a missed day restarts without a shield', () => {
    const before = state({ streak: 5, lastClaim: '2026-12-24', shields: 0 });
    const result = claimStreak(before, '2026-12-26');
    expect(result.restarted).toBe(true);
    expect(result.state.streak).toBe(1);
    expect(result.reward).toBe(10);
  });

  it('a shield covers exactly one missed day and is spent', () => {
    const before = state({ streak: 5, lastClaim: '2026-12-24', shields: 1 });
    const saved = claimStreak(before, '2026-12-26');
    expect(saved.shieldUsed).toBe(true);
    expect(saved.state.streak).toBe(6);
    expect(saved.state.shields).toBe(0);
    // Two missed days are too many even with a shield.
    const tooLate = claimStreak(before, '2026-12-27');
    expect(tooLate.restarted).toBe(true);
    expect(tooLate.state.streak).toBe(1);
    expect(tooLate.state.shields).toBe(1);
  });

  it('every seventh day earns a shield, holding at most two', () => {
    const day7 = claimStreak(state({ streak: 6, lastClaim: '2026-12-24' }), '2026-12-25');
    expect(day7.state.streak).toBe(7);
    expect(day7.reward).toBe(75);
    expect(day7.shieldEarned).toBe(true);
    expect(day7.state.shields).toBe(1);
    const full = claimStreak(
      state({ streak: 13, lastClaim: '2026-12-24', shields: 2 }),
      '2026-12-25',
    );
    expect(full.state.streak).toBe(14);
    expect(full.state.shields).toBe(2);
    expect(full.shieldEarned).toBe(false);
  });

  it('counts days on Cairo time', () => {
    // 22:30 UTC is already the next day in Cairo (UTC+2 in winter).
    expect(cairoDay(new Date('2026-12-24T22:30:00Z'))).toBe('2026-12-25');
    expect(cairoDay(new Date('2026-12-24T10:00:00Z'))).toBe('2026-12-24');
  });
});

describe('weekly halving', () => {
  it('only the part above 1000 is halved', () => {
    expect(halvedBalance(0)).toBe(0);
    expect(halvedBalance(999)).toBe(999);
    expect(halvedBalance(1000)).toBe(1000);
    expect(halvedBalance(1001)).toBe(1000);
    expect(halvedBalance(2000)).toBe(1500);
    expect(halvedBalance(3001)).toBe(2000);
  });

  it('runs once per week, from Monday onward', () => {
    expect(mondayOf('2026-12-28')).toBe('2026-12-28'); // a Monday
    expect(mondayOf('2027-01-03')).toBe('2026-12-28'); // the Sunday after
    const first = applyHalving(emptyDaily(), 2000, '2026-12-30');
    expect(first.applied).toBe(true);
    expect(first.changed).toBe(true);
    expect(first.balance).toBe(1500);
    const again = applyHalving(first.state, 2000, '2027-01-02');
    expect(again.applied).toBe(false);
    expect(again.balance).toBe(2000);
    const nextWeek = applyHalving(first.state, 2000, '2027-01-04');
    expect(nextWeek.applied).toBe(true);
    expect(nextWeek.balance).toBe(1500);
  });

  it('small balances do not use up the week', () => {
    const result = applyHalving(emptyDaily(), 450, '2026-12-28');
    expect(result.applied).toBe(false);
    expect(result.changed).toBe(false);
    expect(result.balance).toBe(450);
    expect(result.state.halvingWeek).toBeNull();
    // Climbing above the floor later that same week still gets halved.
    const later = applyHalving(result.state, 2000, '2026-12-31');
    expect(later.applied).toBe(true);
    expect(later.changed).toBe(true);
    expect(later.balance).toBe(1500);
    expect(later.state.halvingWeek).toBe('2026-12-28');
  });

  it('countdown points at the next Monday', () => {
    const done = state({ halvingWeek: '2026-12-28' });
    expect(daysToHalving(done, '2026-12-28')).toBe(7);
    expect(daysToHalving(done, '2027-01-03')).toBe(1);
    expect(daysToHalving(emptyDaily(), '2026-12-30')).toBe(0);
  });
});

describe('win effect tiers', () => {
  it('games tiers follow payout over bet', () => {
    expect(winTier(0, 10)).toBe('loss');
    expect(winTier(15, 10)).toBe('small');
    expect(winTier(20, 10)).toBe('medium');
    expect(winTier(50, 10)).toBe('big');
    expect(winTier(100, 10)).toBe('jackpot');
    expect(winTier(200, 10)).toBe('jackpot');
  });

  it('skill tiers follow absolute points', () => {
    expect(skillWinTier(0)).toBe('loss');
    expect(skillWinTier(10)).toBe('small');
    expect(skillWinTier(25)).toBe('medium');
    expect(skillWinTier(45)).toBe('big');
    expect(skillWinTier(60)).toBe('jackpot');
  });
});
