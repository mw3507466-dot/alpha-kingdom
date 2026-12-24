// Casino games with virtual points only. Pure logic, easy to test.
export const BETS = [5, 10, 25, 50, 100];
export const MAX_BET = 500;

export type Card = { rank: string; suit: string; value: number };

const RANKS: [string, number][] = [
  ['A', 11],
  ['2', 2],
  ['3', 3],
  ['4', 4],
  ['5', 5],
  ['6', 6],
  ['7', 7],
  ['8', 8],
  ['9', 9],
  ['10', 10],
  ['J', 10],
  ['Q', 10],
  ['K', 10],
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

// Returns the payout (stake back + winnings), 0 on a loss. A natural
// (21 in two cards) beats a 21 built from three or more cards, and only
// pushes against another natural.
export function blackjackPayout(player: Card[], dealer: Card[], bet: number): number {
  const p = handValue(player);
  const d = handValue(dealer);
  if (p > 21) return 0;
  const playerNatural = p === 21 && player.length === 2;
  const dealerNatural = d === 21 && dealer.length === 2;
  if (playerNatural) return dealerNatural ? bet : Math.floor(bet * 2.5);
  if (dealerNatural) return 0;
  if (d > 21 || p > d) return bet * 2;
  if (p === d) return bet;
  return 0;
}

// Where each die value sits on the cube, and how to turn the cube to show
// it. The spin added on top must be whole turns on both axes: a half turn
// would leave the opposite face showing instead of the rolled one.
const DIE_TURNS: Record<number, string> = {
  1: 'rotateX(0deg) rotateY(0deg)',
  2: 'rotateX(90deg) rotateY(0deg)',
  3: 'rotateX(0deg) rotateY(-90deg)',
  4: 'rotateX(0deg) rotateY(90deg)',
  5: 'rotateX(-90deg) rotateY(0deg)',
  6: 'rotateX(0deg) rotateY(180deg)',
};

export function dieTransform(value: number, spins: number): string {
  const turn = DIE_TURNS[value] ?? DIE_TURNS[1];
  return `rotateX(${spins * 720}deg) rotateY(${spins * 720}deg) ${turn}`;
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

// One reel strip: random symbols rolling past, with the result last so the
// strip lands on it. The first cell is never the result, otherwise a repeat
// spin would look like the reel barely moved.
export function slotStrip(symbol: string, rng: () => number = Math.random): string[] {
  const pick = () => SLOT_SYMBOLS[Math.floor(rng() * SLOT_SYMBOLS.length)];
  let first = pick();
  while (first === symbol) first = pick();
  return [first, ...Array.from({ length: 9 }, pick), symbol];
}

export function slotsPayout(reels: string[], bet: number): number {
  if (reels[0] === reels[1] && reels[1] === reels[2])
    return bet * (reels[0] === '👑' ? 20 : reels[0] === '7️⃣' ? 15 : 10);
  if (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2])
    return Math.floor(bet * 1.5);
  return 0;
}

// Wheel of luck odds, in percent. The wheel is drawn with arcs of exactly
// these sizes, so what members see is what they get. Average return is
// 0.99 of the bet: the house edge is small but real.
export const WHEEL_ODDS: { mult: number; weight: number; color: string }[] = [
  { mult: 0, weight: 72, color: '#3d0a14' },
  { mult: 2, weight: 14, color: '#0d5c36' },
  { mult: 3, weight: 7, color: '#0e5a6d' },
  { mult: 5, weight: 4, color: '#5b2a86' },
  { mult: 10, weight: 3, color: '#b8860b' },
];

// Where each multiplier sits on the wheel, degrees clockwise from the top.
export function wheelArcs() {
  let start = 0;
  return WHEEL_ODDS.map((odd) => {
    const sweep = (odd.weight / 100) * 360;
    const arc = { ...odd, start, end: start + sweep, center: start + sweep / 2 };
    start += sweep;
    return arc;
  });
}

export interface WheelSpin {
  mult: number;
  angle: number; // landing point on the wheel, degrees clockwise from top
}

export function spinWheel(rng: () => number = Math.random): WheelSpin {
  const roll = rng() * 100;
  let seen = 0;
  for (const arc of wheelArcs()) {
    seen += arc.weight;
    if (roll < seen) {
      // Land inside the arc, keeping a small margin from its edges.
      const margin = (arc.end - arc.start) * 0.12;
      return {
        mult: arc.mult,
        angle: arc.start + margin + rng() * (arc.end - arc.start - margin * 2),
      };
    }
  }
  const last = wheelArcs()[WHEEL_ODDS.length - 1];
  return { mult: last.mult, angle: last.center };
}

export function wheelPayout(mult: number, bet: number): number {
  return bet * mult;
}

// Win effects grow with the payout: a small win sparkles, a jackpot
// shakes the stage. Losses stay muted.
export type WinTier = 'loss' | 'small' | 'medium' | 'big' | 'jackpot';

export function winTier(payout: number, bet: number): WinTier {
  if (payout <= 0) return 'loss';
  const ratio = bet > 0 ? payout / bet : 0;
  if (ratio >= 10) return 'jackpot';
  if (ratio >= 5) return 'big';
  if (ratio >= 2) return 'medium';
  return 'small';
}

// Skill games pay 0-60 points, so their tiers are absolute.
export function skillWinTier(reward: number): WinTier {
  if (reward <= 0) return 'loss';
  if (reward >= 60) return 'jackpot';
  if (reward >= 40) return 'big';
  if (reward >= 20) return 'medium';
  return 'small';
}

export const WIN_FX: Record<WinTier, { coins: number; vibrate: number[] }> = {
  loss: { coins: 0, vibrate: [25] },
  small: { coins: 8, vibrate: [30] },
  medium: { coins: 20, vibrate: [60, 40, 60] },
  big: { coins: 40, vibrate: [90, 50, 90, 50, 140] },
  jackpot: { coins: 70, vibrate: [120, 60, 120, 60, 200, 60, 300] },
};
