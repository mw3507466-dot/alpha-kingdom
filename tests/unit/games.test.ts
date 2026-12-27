import { beforeEach, describe, expect, it } from 'vitest';
import {
  blackjackPayout,
  dicePayout,
  dieTransform,
  guessPayout,
  handValue,
  slotStrip,
  slotsPayout,
  wheelPayout,
  type Card,
} from '../../src/lib/games';
import { isEmail, loginEmailFor, randomInternalEmail } from '../../src/lib/account';
import { errorText } from '../../src/lib/errors';
import {
  dodgeReward,
  emptySkillStats,
  finishSkillRun,
  memoryReward,
  penaltyReward,
  penaltyShot,
  reactionReward,
  targetReward,
  todayKey,
} from '../../src/lib/skillGames';
import { claimDailyReward, runWeeklyHalving } from '../../src/lib/daily';
import { loadProgress, saveProgress } from '../../src/lib/progress';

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
  it('a natural beats a three-card 21 and only pushes another natural', () => {
    const natural = [card('A', 11), card('K', 10)];
    const threeCard21 = [card('7', 7), card('7', 7), card('7', 7)];
    expect(blackjackPayout(natural, threeCard21, 10)).toBe(25);
    expect(blackjackPayout(threeCard21, natural, 10)).toBe(0);
    expect(blackjackPayout(natural, [card('A', 11), card('Q', 10)], 10)).toBe(10);
    expect(blackjackPayout(threeCard21, threeCard21, 10)).toBe(10);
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
    expect(wheelPayout(10, 10)).toBe(100);
    expect(wheelPayout(0, 10)).toBe(0);
  });
});

describe('dice and slots scenes', () => {
  it('the die only ever spins whole turns, so the rolled face shows', () => {
    for (let spins = 0; spins <= 5; spins++) {
      for (let value = 1; value <= 6; value++) {
        const [, x, y] = dieTransform(value, spins).match(
          /rotateX\((-?\d+)deg\) rotateY\((-?\d+)deg\)/,
        )!;
        expect(Number(x) % 360).toBe(0);
        expect(Number(y) % 360).toBe(0);
      }
    }
    expect(dieTransform(6, 1)).toContain('rotateY(720deg) rotateX(0deg) rotateY(180deg)');
    expect(dieTransform(3, 3)).toContain('rotateY(2160deg) rotateX(0deg) rotateY(-90deg)');
  });

  it('a slot strip lands on its result and never starts on it', () => {
    let roll = 0;
    const strip = slotStrip('👑', () => (roll += 0.37) % 1);
    expect(strip).toHaveLength(11);
    expect(strip[strip.length - 1]).toBe('👑');
    expect(strip[0]).not.toBe('👑');
  });
});

describe('one balance for games and progress', () => {
  beforeEach(() => localStorage.clear());

  const history = [{ game: 'dice', bet: 10, payout: 20, at: '2026-12-24T10:00:00.000Z' }];

  it('progress reads the games balance, not a stale snapshot', () => {
    localStorage.setItem(
      'ak-games-u1',
      JSON.stringify({
        balance: 350,
        history,
        skillStats: { earnedToday: 40 },
        refillDate: '2026-12-24',
      }),
    );
    localStorage.setItem(
      'ak-progress-u1',
      JSON.stringify({
        balance: 100,
        claimedTasks: ['first'],
        claimedAchievements: [],
        owned: [],
        title: '',
      }),
    );
    const progress = loadProgress('u1');
    expect(progress.balance).toBe(350);
    expect(progress.claimedTasks).toEqual(['first']);
  });

  it('saving progress moves both balances and keeps game results', () => {
    localStorage.setItem(
      'ak-games-u1',
      JSON.stringify({
        balance: 350,
        history,
        skillStats: { earnedToday: 40 },
        refillDate: '2026-12-24',
      }),
    );
    saveProgress('u1', { ...loadProgress('u1'), balance: 300 });
    expect(loadProgress('u1').balance).toBe(300);
    const games = JSON.parse(localStorage.getItem('ak-games-u1')!);
    expect(games.balance).toBe(300);
    expect(games.history).toEqual(history);
    expect(games.skillStats).toEqual({ earnedToday: 40 });
    expect(games.refillDate).toBe('2026-12-24');
    expect(JSON.parse(localStorage.getItem('ak-progress-u1')!).balance).toBe(300);
  });

  it('a broken balance falls back instead of wiping the stored one', () => {
    expect(loadProgress('nobody').balance).toBe(200);
    localStorage.setItem('ak-games-u1', JSON.stringify({ balance: 'oops', history }));
    localStorage.setItem('ak-progress-u1', JSON.stringify({ balance: 250 }));
    expect(loadProgress('u1').balance).toBe(250);
    saveProgress('u1', { ...loadProgress('u1'), balance: Number.NaN });
    expect(loadProgress('u1').balance).toBe(250);
    expect(JSON.parse(localStorage.getItem('ak-games-u1')!).history).toEqual(history);
  });

  it('daily claim and halving move the same balance the games see', () => {
    localStorage.setItem('ak-games-u1', JSON.stringify({ balance: 350, history }));
    localStorage.setItem('ak-progress-u1', JSON.stringify({ balance: 100 }));
    const claim = claimDailyReward('u1', '2026-12-24');
    expect(claim.reward).toBe(10);
    expect(loadProgress('u1').balance).toBe(360);
    expect(JSON.parse(localStorage.getItem('ak-games-u1')!).history).toEqual(history);

    localStorage.setItem('ak-games-u1', JSON.stringify({ balance: 2000, history }));
    const halving = runWeeklyHalving('u1', '2026-12-28');
    expect(halving.changed).toBe(true);
    expect(loadProgress('u1').balance).toBe(1500);
    expect(JSON.parse(localStorage.getItem('ak-games-u1')!).history).toEqual(history);
  });
});

describe('signup without email', () => {
  it('uses a random internal email, not one made from the name', () => {
    const a = randomInternalEmail();
    const b = randomInternalEmail();
    expect(isEmail(a)).toBe(true);
    expect(a.endsWith('@alpha-kingdom.app')).toBe(true);
    expect(a).not.toBe(b);
  });
  it('login by name needs the current alias, old names are refused', () => {
    expect(loginEmailFor('شارلوك', 'member-x@alpha-kingdom.app')).toBe(
      'member-x@alpha-kingdom.app',
    );
    expect(loginEmailFor('محمود', null)).toBeNull();
    expect(loginEmailFor('محمود', '')).toBeNull();
    expect(loginEmailFor('Me@Example.com', null)).toBe('me@example.com');
  });
  it('username change errors have their own messages', () => {
    const t = ((k: string) => k) as never;
    expect(errorText(new Error('username_change_too_soon'), t)).toBe(
      'errors.username_change_too_soon',
    );
    expect(errorText(new Error('username_held'), t)).toBe('errors.username_held');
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

  it('the skill day rolls over at Cairo midnight', () => {
    // 22:30 UTC is already the next day in Cairo (UTC+2 in winter).
    expect(todayKey(new Date('2026-12-24T21:59:00Z'))).toBe('2026-12-24');
    expect(todayKey(new Date('2026-12-24T22:30:00Z'))).toBe('2026-12-25');
    const spent = {
      ...emptySkillStats('2026-12-24'),
      earnedToday: 300,
      attemptsToday: { penalty: 5 },
    };
    const stillToday = finishSkillRun(spent, 'penalty', 500, 60, new Date('2026-12-24T21:59:00Z'));
    expect(stillToday.reward).toBe(0);
    expect(stillToday.capped).toBe(true);
    const nextDay = finishSkillRun(spent, 'penalty', 500, 60, new Date('2026-12-24T22:30:00Z'));
    expect(nextDay.reward).toBe(60);
    expect(nextDay.stats.date).toBe('2026-12-25');
    expect(nextDay.stats.earnedToday).toBe(60);
  });
});
