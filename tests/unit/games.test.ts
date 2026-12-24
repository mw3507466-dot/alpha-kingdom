import { describe, expect, it } from 'vitest';
import {
  blackjackPayout,
  dicePayout,
  guessPayout,
  handValue,
  slotsPayout,
  wheelPayout,
  type Card,
} from '../../src/lib/games';
import { internalEmail, isEmail, loginEmail } from '../../src/lib/account';
import {
  dodgeReward,
  emptySkillStats,
  finishSkillRun,
  memoryReward,
  penaltyReward,
  penaltyShot,
  reactionReward,
  targetReward,
} from '../../src/lib/skillGames';

const card = (rank: string, value: number): Card => ({ rank, suit: '♠', value });

describe('blackjack', () => {
  it('counts aces soft', () => {
    expect(handValue([card('A', 11), card('9', 9)])).toBe(20);
    expect(handValue([card('A', 11), card('9', 9), card('5', 5)])).toBe(15);
  });
  it('pays blackjack, win, draw and loss', () => {
    expect(blackjackPayout([card('A', 11), card('K', 10)], [card('9', 9), card('8', 8)], 10)).toBe(
      25,
    );
    expect(blackjackPayout([card('10', 10), card('9', 9)], [card('9', 9), card('8', 8)], 10)).toBe(
      20,
    );
    expect(blackjackPayout([card('10', 10), card('8', 8)], [card('9', 9), card('9', 9)], 10)).toBe(
      10,
    );
    expect(
      blackjackPayout(
        [card('10', 10), card('9', 9), card('5', 5)],
        [card('9', 9), card('8', 8)],
        10,
      ),
    ).toBe(0);
  });
});

describe('casino payouts', () => {
  it('dice, guess, slots and wheel', () => {
    expect(dicePayout(6, 2, 10)).toBe(20);
    expect(dicePayout(3, 3, 10)).toBe(10);
    expect(guessPayout(7, 7, 10)).toBe(80);
    expect(guessPayout(7, 2, 10)).toBe(0);
    expect(slotsPayout(['👑', '👑', '👑'], 10)).toBe(200);
    expect(slotsPayout(['⭐', '⭐', '🍒'], 10)).toBe(15);
    expect(wheelPayout(11, 10)).toBe(100);
    expect(wheelPayout(0, 10)).toBe(0);
  });
});

describe('signup without email', () => {
  it('derives a stable internal email from the name', () => {
    expect(internalEmail('محمد علي')).toBe(internalEmail('  محمد   علي '));
    expect(isEmail(internalEmail('『 A.L.F. ♛ ZERO 』'))).toBe(true);
    expect(internalEmail('محمد')).not.toBe(internalEmail('علي'));
  });
  it('login accepts a name or a real email', () => {
    expect(loginEmail('محمد')).toBe(internalEmail('محمد'));
    expect(loginEmail('Me@Example.com')).toBe('me@example.com');
  });
});

describe('skill game rewards', () => {
  it('penalty rewards goals and sweet-spot power', () => {
    expect(penaltyShot(0, 4, 70)).toBe('goal');
    expect(penaltyShot(4, 4, 70)).toBe('saved');
    expect(penaltyShot(0, 4, 99)).toBe('over');
    expect(penaltyShot(0, 4, 10)).toBe('weak');
    expect(penaltyReward(5, 5)).toBe(60);
    expect(penaltyReward(2, 1)).toBe(21);
    expect(penaltyReward(0, 0)).toBe(0);
  });

  it('target, memory, reaction and dodge pay more for better play', () => {
    expect(targetReward(20, 10, 2)).toBe(48);
    expect(targetReward(5, 2, 8)).toBe(4);
    expect(memoryReward(6, 12)).toBe(53);
    expect(memoryReward(18, 60)).toBe(19);
    expect(reactionReward(210, 250)).toBeGreaterThan(reactionReward(450, 520));
    expect(reactionReward(950, 1000)).toBe(0);
    expect(dodgeReward(45, 20)).toBe(60);
    expect(dodgeReward(10, 2)).toBe(15);
  });

  it('caps rewarded tries and total skill earnings each day', () => {
    const now = new Date('2026-12-24T12:00:00');
    let stats = emptySkillStats('2026-12-24');
    for (let i = 0; i < 5; i++) {
      const run = finishSkillRun(stats, 'penalty', 500, 60, now);
      expect(run.reward).toBe(60);
      stats = run.stats;
    }
    const practice = finishSkillRun(stats, 'penalty', 600, 60, now);
    expect(practice.reward).toBe(0);
    expect(practice.stats.best.penalty).toBe(600);
    expect(practice.stats.earnedToday).toBe(300);

    const capped = finishSkillRun(practice.stats, 'target', 500, 60, now);
    expect(capped.reward).toBe(0);

    const tomorrow = finishSkillRun(
      capped.stats,
      'target',
      500,
      60,
      new Date('2026-12-25T12:00:00'),
    );
    expect(tomorrow.reward).toBe(60);
    expect(tomorrow.stats.earnedToday).toBe(60);
  });
});
