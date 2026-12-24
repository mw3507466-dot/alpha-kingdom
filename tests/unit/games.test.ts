import { describe, expect, it } from 'vitest';
import {
  blackjackPayout, dicePayout, guessPayout, handValue, slotsPayout, wheelPayout,
  type Card,
} from '../../src/lib/games';
import { internalEmail, isEmail, loginEmail } from '../../src/lib/account';

const card = (rank: string, value: number): Card => ({ rank, suit: '♠', value });

describe('blackjack', () => {
  it('counts aces soft', () => {
    expect(handValue([card('A', 11), card('9', 9)])).toBe(20);
    expect(handValue([card('A', 11), card('9', 9), card('5', 5)])).toBe(15);
  });
  it('pays blackjack, win, draw and loss', () => {
    expect(blackjackPayout([card('A', 11), card('K', 10)], [card('9', 9), card('8', 8)], 10)).toBe(25);
    expect(blackjackPayout([card('10', 10), card('9', 9)], [card('9', 9), card('8', 8)], 10)).toBe(20);
    expect(blackjackPayout([card('10', 10), card('8', 8)], [card('9', 9), card('9', 9)], 10)).toBe(10);
    expect(blackjackPayout([card('10', 10), card('9', 9), card('5', 5)], [card('9', 9), card('8', 8)], 10)).toBe(0);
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
