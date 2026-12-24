// Casino games with virtual points only. Pure logic, easy to test.
export const BETS = [5, 10, 25, 50, 100];
export const MAX_BET = 500;

export type Card = { rank: string; suit: string; value: number };

const RANKS: [string, number][] = [
  ['A', 11], ['2', 2], ['3', 3], ['4', 4], ['5', 5], ['6', 6], ['7', 7],
  ['8', 8], ['9', 9], ['10', 10], ['J', 10], ['Q', 10], ['K', 10],
];
const SUITS = ['♠', '♥', '♦', '♣'];

export function drawCard(rng: () => number = Math.random): Card {
  const [rank, value] = RANKS[Math.floor(rng() * RANKS.length)];
  return { rank, suit: SUITS[Math.floor(rng() * SUITS.length)], value };
}

export function handValue(cards: Card[]): number {
  let total = cards.reduce((sum, c) => sum + c.value, 0);
  let aces = cards.filter((c) => c.rank === 'A').length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
}

// Returns the payout (stake back + winnings), 0 on a loss.
export function blackjackPayout(player: Card[], dealer: Card[], bet: number): number {
  const p = handValue(player);
  const d = handValue(dealer);
  if (p > 21) return 0;
  if (p === 21 && player.length === 2 && d !== 21) return Math.floor(bet * 2.5);
  if (d > 21 || p > d) return bet * 2;
  if (p === d) return bet;
  return 0;
}

export function dicePayout(player: number, house: number, bet: number): number {
  if (player > house) return bet * 2;
  if (player === house) return bet;
  return 0;
}

export function guessPayout(pick: number, rolled: number, bet: number): number {
  return pick === rolled ? bet * 8 : 0;
}

export const SLOT_SYMBOLS = ['👑', '💎', '⭐', '🍒', '🔔', '7️⃣'];

export function slotsPayout(reels: string[], bet: number): number {
  if (reels[0] === reels[1] && reels[1] === reels[2])
    return bet * (reels[0] === '👑' ? 20 : reels[0] === '7️⃣' ? 15 : 10);
  if (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2])
    return Math.floor(bet * 1.5);
  return 0;
}

export const WHEEL = [0, 2, 0, 3, 0, 2, 5, 0, 2, 0, 3, 10];

export function wheelPayout(index: number, bet: number): number {
  return bet * WHEEL[index % WHEEL.length];
}
