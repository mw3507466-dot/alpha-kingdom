import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAuth } from '../features/auth/AuthContext';
import { fmtNumber } from '../lib/format';
import {
  BETS,
  SLOT_SYMBOLS,
  WIN_FX,
  blackjackPayout,
  dicePayout,
  dieTransform,
  drawCard,
  guessPayout,
  handValue,
  skillWinTier,
  slotStrip,
  slotsPayout,
  spinWheel,
  wheelArcs,
  wheelPayout,
  winTier,
  type Card,
  type WinTier,
} from '../lib/games';
import { cairoDay, runWeeklyHalving } from '../lib/daily';
import { loadProgress, saveProgress } from '../lib/progress';
import { adoptServerBalance } from '../lib/walletSync';
import SkillGames from './SkillGames';
import {
  emptySkillStats,
  finishSkillRun,
  type SkillGameKey,
  type SkillStats,
} from '../lib/skillGames';

type GameKey = 'blackjack' | 'dice' | 'guess' | 'slots' | 'wheel';
interface Result {
  game: GameKey | SkillGameKey;
  bet: number;
  payout: number;
  score?: number;
  at: string;
}

// Dice was removed on purpose; the rest of the games stay as they are.
const GAMES: GameKey[] = ['blackjack', 'guess', 'slots', 'wheel'];
const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, reducedMotion() ? 0 : ms));

// One playing card that flies in and flips over in 3D.
function PlayingCard({ card, faceDown, delay }: { card: Card; faceDown?: boolean; delay: number }) {
  const red = card.suit === '♥' || card.suit === '♦';
  return (
    <div
      className={`playing-card${faceDown ? ' face-down' : ''}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="playing-card-inner">
        <div className={`playing-card-face playing-card-front${red ? ' red' : ''}`}>
          <span>{card.rank}</span>
          <span className="suit">{card.suit}</span>
        </div>
        <div className="playing-card-face playing-card-back">♛</div>
      </div>
    </div>
  );
}

const PIPS: Record<number, string> = {
  1: '●',
  2: '● ●',
  3: '●●●',
  4: '●● ●●',
  5: '●●●●●',
  6: '●●● ●●●',
};

function Die({ value, spins, rolling }: { value: number; spins: number; rolling: boolean }) {
  const faces: [number, string][] = [
    [1, 'translateZ(39px)'],
    [6, 'rotateY(180deg) translateZ(39px)'],
    [3, 'rotateY(90deg) translateZ(39px)'],
    [4, 'rotateY(-90deg) translateZ(39px)'],
    [5, 'rotateX(90deg) translateZ(39px)'],
    [2, 'rotateX(-90deg) translateZ(39px)'],
  ];
  return (
    <div>
      <div className={`die-scene${rolling ? ' die-bounce' : ''}`}>
        <div
          className="die"
          style={{
            transform: dieTransform(value, spins),
          }}
        >
          {faces.map(([n, place]) => (
            <div key={n} className="die-face" style={{ transform: place }}>
              <span className="pips">{PIPS[n]}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="die-shadow" />
    </div>
  );
}

// Coins, sparks and a flying amount when a round pays out. The bigger
// the win, the bigger the show; a loss only fades quietly.
const FX_ICONS: Record<WinTier, string[]> = {
  loss: [],
  small: ['✨', '🪙'],
  medium: ['✨', '🪙', '⭐'],
  big: ['🪙', '⭐', '💎', '✨'],
  jackpot: ['👑', '💎', '🪙', '⭐', '🎰'],
};

function WinFx({ amount, tier, fxKey }: { amount: number; tier: WinTier; fxKey: number }) {
  const coins = WIN_FX[tier].coins;
  const sparks = useMemo(
    () =>
      Array.from({ length: coins }, (_, i) => {
        const angle = (i / Math.max(coins, 1)) * Math.PI * 2 + ((fxKey + i * 37) % 40) / 100;
        const dist = 70 + Math.random() * (tier === 'jackpot' ? 230 : tier === 'big' ? 180 : 120);
        return {
          dx: `${Math.cos(angle) * dist}px`,
          dy: `${Math.sin(angle) * dist - 40}px`,
          icon: FX_ICONS[tier][i % FX_ICONS[tier].length],
          delay: `${Math.random() * (tier === 'jackpot' ? 420 : 160)}ms`,
        };
      }),
    [fxKey, coins, tier],
  );
  return (
    <div className={`fx-layer fx-${tier}`} key={fxKey} aria-hidden="true">
      {sparks.map((s, i) => (
        <span
          key={i}
          className="fx-spark"
          style={{ '--dx': s.dx, '--dy': s.dy, animationDelay: s.delay } as React.CSSProperties}
        >
          {s.icon}
        </span>
      ))}
      <span className="fx-amount">{amount > 0 ? `+${amount}` : amount} 🪙</span>
    </div>
  );
}

export default function Games() {
  const { t, i18n } = useTranslation();
  const { session } = useAuth();
  const uid = session?.user.id ?? 'guest';
  const storeKey = `ak-games-${uid}`;
  const [game, setGame] = useState<GameKey>('blackjack');
  const [bet, setBet] = useState(10);
  const [balance, setBalance] = useState(100);
  const [history, setHistory] = useState<Result[]>([]);
  const [skillStats, setSkillStats] = useState<SkillStats>(() => emptySkillStats());
  const [refillDate, setRefillDate] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState(7);
  // blackjack state
  const [player, setPlayer] = useState<Card[]>([]);
  const [dealer, setDealer] = useState<Card[]>([]);
  const [playing, setPlaying] = useState(false);
  const [round, setRound] = useState(0);
  // simple-game scenes
  const [dice, setDice] = useState<[number, number]>([6, 1]);
  const [diceSpins, setDiceSpins] = useState(0);
  const [reels, setReels] = useState<string[][]>([['👑'], ['💎'], ['⭐']]);
  const [reelOn, setReelOn] = useState(false);
  const [slotSpin, setSlotSpin] = useState(0);
  const [slotWin, setSlotWin] = useState(false);
  const [wheelRot, setWheelRot] = useState(0);
  const [guessShown, setGuessShown] = useState<number | null>(null);
  const [guessSpinning, setGuessSpinning] = useState(false);
  const [fx, setFx] = useState<{ amount: number; tier: WinTier; key: number } | null>(null);
  const [shake, setShake] = useState(false);

  // Casino rounds settle after an animation and skill runs can finish in
  // between, so anything a settle reads must come from refs holding the
  // latest values, never from the render the round started in.
  const balanceRef = useRef(100);
  const historyRef = useRef<Result[]>([]);
  const skillStatsRef = useRef<SkillStats>(skillStats);
  const refillRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const handPhase = useRef<'idle' | 'playing' | 'settling'>('idle');
  const handBet = useRef(0);
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slotTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function setBusyBoth(next: boolean) {
    busyRef.current = next;
    setBusy(next);
  }

  useEffect(
    () => () => {
      if (shakeTimer.current) clearTimeout(shakeTimer.current);
      if (slotTimer.current) clearTimeout(slotTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (session) {
      const run = runWeeklyHalving(session.user.id);
      if (run.changed)
        setMsg(
          t('daily.halved', {
            before: fmtNumber(run.before, i18n.language),
            after: fmtNumber(run.after, i18n.language),
          }),
        );
    }
    // One balance everywhere: the games store holds it, progress mirrors
    // it, and loadProgress already falls back to progress (then 100) when
    // the games balance is missing or broken.
    const loadedBalance = loadProgress(uid).balance;
    let loadedHistory: Result[] = [];
    let loadedSkill = emptySkillStats();
    let loadedRefill: string | null = null;
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) ?? 'null') as {
        balance?: number;
        history?: Result[];
        skillStats?: SkillStats;
        refillDate?: string;
      } | null;
      if (saved) {
        if (Array.isArray(saved.history)) loadedHistory = saved.history.slice(0, 30);
        if (saved.skillStats && typeof saved.skillStats === 'object') {
          loadedSkill = {
            ...emptySkillStats(),
            ...saved.skillStats,
            earnedToday: Number.isFinite(saved.skillStats.earnedToday)
              ? saved.skillStats.earnedToday
              : 0,
            attemptsToday: saved.skillStats.attemptsToday ?? {},
            best: saved.skillStats.best ?? {},
            records: Array.isArray(saved.skillStats.records)
              ? saved.skillStats.records.slice(0, 30)
              : [],
          };
        }
        if (typeof saved.refillDate === 'string') loadedRefill = saved.refillDate;
      }
    } catch {
      /* fresh start */
    }
    balanceRef.current = loadedBalance;
    historyRef.current = loadedHistory;
    skillStatsRef.current = loadedSkill;
    refillRef.current = loadedRefill;
    setBalance(loadedBalance);
    setHistory(loadedHistory);
    setSkillStats(loadedSkill);
    setRefillDate(loadedRefill);
    if (session) {
      // Halving first, so the balance read afterwards already includes it.
      Promise.resolve(supabase.rpc('apply_halving'))
        .then(() =>
          supabase.from('wallets').select('balance').eq('user_id', session.user.id).single(),
        )
        .then(
          ({ data }) => {
            const server = data ? Number(data.balance) : NaN;
            // Only adopt the wallet balance if nothing has moved locally
            // since the page loaded; a late answer must not erase a round.
            if (
              Number.isFinite(server) &&
              !busyRef.current &&
              handPhase.current === 'idle' &&
              balanceRef.current === loadedBalance
            )
              save(server, historyRef.current, skillStatsRef.current);
          },
          () => undefined,
        );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey]);

  // The win show ends on its own; bigger wins stay up a little longer.
  useEffect(() => {
    if (!fx) return;
    const timer = setTimeout(() => setFx(null), fx.tier === 'jackpot' ? 2600 : 1700);
    return () => clearTimeout(timer);
  }, [fx]);

  function celebrate(amount: number, tier: WinTier) {
    setFx({ amount, tier, key: Date.now() });
    if (!reducedMotion() && 'vibrate' in navigator) navigator.vibrate(WIN_FX[tier].vibrate);
  }

  // Every balance move goes through here so the games store and progress
  // (shop, rewards, daily, wallet) always agree, and neither write drops
  // the other store's fields.
  function save(
    nextBalance: number,
    nextHistory: Result[],
    nextSkill = skillStatsRef.current,
    nextRefill = refillRef.current,
  ) {
    const safeBalance = Number.isFinite(nextBalance) ? nextBalance : balanceRef.current;
    const cappedHistory = nextHistory.slice(0, 30);
    balanceRef.current = safeBalance;
    historyRef.current = cappedHistory;
    skillStatsRef.current = nextSkill;
    refillRef.current = nextRefill;
    setBalance(safeBalance);
    setHistory(cappedHistory);
    setSkillStats(nextSkill);
    setRefillDate(nextRefill);
    try {
      localStorage.setItem(
        storeKey,
        JSON.stringify({
          balance: safeBalance,
          history: cappedHistory,
          skillStats: nextSkill,
          refillDate: nextRefill,
        }),
      );
    } catch {
      /* private mode */
    }
    saveProgress(uid, { ...loadProgress(uid), balance: safeBalance });
  }

  // Settle one round: local balance always moves; the wallet syncs when the
  // database is ready, and a failed sync never blocks the game. Blackjack
  // already took its bet at the deal, so it only adds the payout back.
  async function settle(key: GameKey, payout: number, wager: number, betTaken = false) {
    const next = balanceRef.current + (betTaken ? payout : payout - wager);
    const entry: Result = { game: key, bet: wager, payout, at: new Date().toISOString() };
    save(next, [entry, ...historyRef.current]);
    setMsg(
      payout > wager
        ? t('games.won', { amount: payout - wager })
        : payout === wager
          ? t('games.draw')
          : t('games.lost', { amount: wager }),
    );
    if (payout > wager) celebrate(payout - wager, winTier(payout, wager));
    if (payout === 0) {
      celebrate(-wager, 'loss');
      setShake(true);
      if (shakeTimer.current) clearTimeout(shakeTimer.current);
      shakeTimer.current = setTimeout(() => setShake(false), 500);
    }
    if (session) {
      try {
        const { data, error } = await supabase.rpc('settle_game', {
          p_game: key,
          p_bet: wager,
          p_payout: payout,
        });
        // Apply only the server's correction on top of whatever the
        // balance is now, so a skill reward earned meanwhile survives.
        if (typeof data === 'number' && Number.isFinite(data))
          save(balanceRef.current + (data - next), historyRef.current);
        else if (error) {
          // The round was refused: show what the wallet really holds.
          const server = await adoptServerBalance(uid);
          if (server !== null) save(server, historyRef.current);
        }
      } catch {
        /* local balance already settled */
      }
    }
  }

  // Skill rewards follow performance, with a daily cap in finishSkillRun.
  function settleSkill(game: SkillGameKey, score: number, rawReward: number) {
    const finished = finishSkillRun(skillStatsRef.current, game, score, rawReward);
    const entry: Result = {
      game,
      bet: 0,
      payout: finished.reward,
      score,
      at: new Date().toISOString(),
    };
    const next = balanceRef.current + finished.reward;
    save(next, [entry, ...historyRef.current], finished.stats);
    setMsg(
      finished.reward > 0
        ? `${t('games.skillWon', { amount: finished.reward, score })}${finished.capped ? ` • ${t('games.practice')}` : ''}`
        : finished.capped
          ? t('games.skillPractice', { score })
          : `${score} ${t('games.score')}`,
    );
    if (finished.reward > 0) celebrate(finished.reward, skillWinTier(finished.reward));
    if (session && finished.reward > 0) {
      void supabase
        .rpc('settle_skill_game', { p_game: game, p_score: score, p_reward: finished.reward })
        .then(
          ({ data }) => {
            if (typeof data === 'number' && Number.isFinite(data))
              save(balanceRef.current + (data - next), historyRef.current, skillStatsRef.current);
          },
          () => undefined,
        );
    }
    return finished.reward;
  }

  function canBet(wager: number) {
    if (wager > balanceRef.current) {
      setMsg(t('games.noBalance'));
      return false;
    }
    return true;
  }

  // One free refill a day, counted on Cairo time like the daily streak.
  function refill() {
    if (busyRef.current || handPhase.current !== 'idle') return;
    const today = cairoDay();
    if (refillRef.current === today) {
      setMsg(t('daily.claimed'));
      return;
    }
    save(100, historyRef.current, skillStatsRef.current, today);
    setMsg('');
    if (session)
      void supabase.rpc('claim_refill').then(
        ({ data }) => {
          if (typeof data === 'number') save(data, historyRef.current);
        },
        () => undefined,
      );
  }

  function startBlackjack() {
    if (busyRef.current || handPhase.current !== 'idle' || !canBet(bet)) return;
    const wager = bet;
    const cards = [drawCard(), drawCard()];
    const house = [drawCard(), drawCard()];
    handBet.current = wager;
    handPhase.current = 'playing';
    // The bet leaves the balance at the deal, so switching games or
    // closing the page mid-hand cannot dodge a losing hand.
    save(balanceRef.current - wager, historyRef.current);
    setRound((r) => r + 1);
    setPlayer(cards);
    setDealer(house);
    setPlaying(true);
    setMsg('');
    setFx(null);
    if (handValue(cards) === 21) void stand(cards, house, wager);
  }

  async function stand(cards = player, houseCards = dealer, wager = handBet.current) {
    if (handPhase.current !== 'playing' || busyRef.current) return;
    handPhase.current = 'settling';
    setPlaying(false); // flips the dealer's hidden card over
    setBusyBoth(true);
    try {
      const house = [...houseCards];
      const playerTotal = handValue(cards);
      const playerNatural = playerTotal === 21 && cards.length === 2;
      // No dealer draw against a bust or a natural; the hand is already over.
      if (playerTotal <= 21 && !playerNatural) while (handValue(house) < 17) house.push(drawCard());
      setDealer(house);
      await wait(750);
      await settle('blackjack', blackjackPayout(cards, house, wager), wager, true);
    } finally {
      handPhase.current = 'idle';
      setBusyBoth(false);
    }
  }

  function hit() {
    if (busyRef.current || handPhase.current !== 'playing') return;
    const cards = [...player, drawCard()];
    setPlayer(cards);
    if (handValue(cards) >= 21) void stand(cards);
  }

  async function playSimple(key: GameKey) {
    if (busyRef.current || handPhase.current !== 'idle' || !canBet(bet)) return;
    const wager = bet;
    setBusyBoth(true);
    setMsg('');
    setFx(null);
    setSlotWin(false);
    let payout = 0;
    let sceneMs = 1000;
    let cycler: ReturnType<typeof setInterval> | null = null;
    try {
      if (key === 'dice') {
        const mine = 1 + Math.floor(Math.random() * 6);
        const house = 1 + Math.floor(Math.random() * 6);
        setDice([mine, house]);
        setDiceSpins((s) => s + 1);
        payout = dicePayout(mine, house, wager);
        sceneMs = 1050;
      } else if (key === 'guess') {
        const rolled = 1 + Math.floor(Math.random() * 10);
        setGuessSpinning(true);
        cycler = setInterval(() => setGuessShown(1 + Math.floor(Math.random() * 10)), 90);
        await wait(950);
        clearInterval(cycler);
        cycler = null;
        setGuessSpinning(false);
        setGuessShown(rolled);
        payout = guessPayout(pick, rolled, wager);
        sceneMs = 350;
      } else if (key === 'slots') {
        const final = [0, 1, 2].map(
          () => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)],
        );
        // Each reel is a strip of symbols that rolls down to its result.
        // A fresh key remounts the strip at the top, so a repeat spin
        // rolls the full strip instead of easing back from the last one.
        setReels(final.map((symbol) => slotStrip(symbol)));
        setSlotSpin((s) => s + 1);
        setReelOn(false);
        requestAnimationFrame(() => requestAnimationFrame(() => setReelOn(true)));
        payout = slotsPayout(final, wager);
        sceneMs = 1500;
        if (slotTimer.current) clearTimeout(slotTimer.current);
        slotTimer.current = setTimeout(
          () => setSlotWin(payout > wager),
          reducedMotion() ? 0 : 1350,
        );
      } else if (key === 'wheel') {
        const spin = spinWheel();
        setWheelRot((rot) => {
          const turns = Math.ceil(rot / 360) + 5;
          return turns * 360 - spin.angle;
        });
        payout = wheelPayout(spin.mult, wager);
        sceneMs = 1800;
      }
      await wait(sceneMs);
      await settle(key, payout, wager);
    } finally {
      if (cycler) clearInterval(cycler);
      setGuessSpinning(false);
      setBusyBoth(false);
    }
  }

  const arcs = wheelArcs();
  const wheelBg = `conic-gradient(${arcs
    .map((arc) => `${arc.color} ${arc.start}deg ${arc.end}deg`)
    .join(', ')})`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold brand">{t('games.title')}</h1>
          <p className="muted">{t('games.note')}</p>
        </div>
        <div className="card text-center">
          <p className="muted text-sm">{t('games.balance')}</p>
          <p className="text-3xl brand balance-pop" key={balance}>
            {fmtNumber(balance, i18n.language)} 🪙
          </p>
        </div>
      </div>

      <div className="game-tabs">
        {GAMES.map((g) => (
          <button
            key={g}
            className={`btn ${game === g ? 'btn-gold' : 'btn-ghost'}`}
            disabled={playing && game !== g}
            onClick={() => {
              setGame(g);
              setMsg('');
              setFx(null);
            }}
          >
            {t(`games.${g}`)}
          </button>
        ))}
      </div>

      <div className="card space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="label !mb-0">{t('games.bet')}</span>
          {BETS.map((b) => (
            <button
              key={b}
              className={`btn chip-btn ${bet === b ? 'btn-gold' : 'btn-ghost'}`}
              disabled={playing || busy}
              onClick={() => setBet(b)}
            >
              {b}
            </button>
          ))}
        </div>

        <div
          className={`casino-stage${shake ? ' stage-shake' : ''}${fx ? ` stage-win-${fx.tier}` : ''}`}
        >
          <div className="casino-felt" aria-hidden="true" />
          {fx && <WinFx amount={fx.amount} tier={fx.tier} fxKey={fx.key} />}

          {game === 'blackjack' && (
            <div className="space-y-4 text-center">
              <div>
                <p className="muted">{t('games.dealer')}</p>
                <div className="hand-3d" dir="ltr">
                  {dealer.map((c, i) => (
                    <PlayingCard
                      key={`${round}-d${i}`}
                      card={c}
                      delay={i * 160 + 80}
                      faceDown={playing && i === 1}
                    />
                  ))}
                </div>
                {dealer.length > 0 && !playing && (
                  <span className="hand-total">{handValue(dealer)}</span>
                )}
              </div>
              <div>
                <p className="muted">{t('games.you')}</p>
                <div className="hand-3d" dir="ltr">
                  {player.map((c, i) => (
                    <PlayingCard key={`${round}-p${i}`} card={c} delay={i * 160} />
                  ))}
                </div>
                {player.length > 0 && <span className="hand-total">{handValue(player)}</span>}
              </div>
              {playing ? (
                <div className="flex gap-2 justify-center">
                  <button className="btn btn-gold" disabled={busy} onClick={hit}>
                    {t('games.hit')}
                  </button>
                  <button className="btn" disabled={busy} onClick={() => void stand()}>
                    {t('games.stand')}
                  </button>
                </div>
              ) : (
                <button className="btn btn-gold" disabled={busy} onClick={startBlackjack}>
                  {t('games.deal')}
                </button>
              )}
            </div>
          )}

          {game === 'dice' && (
            <div className="space-y-3 text-center">
              <div className="dice-row" dir="ltr">
                <div>
                  <Die value={dice[0]} spins={diceSpins} rolling={busy} />
                  <p className="muted mt-1">
                    {t('games.you')}: {dice[0]}
                  </p>
                </div>
                <span className="text-2xl brand">×</span>
                <div>
                  <Die value={dice[1]} spins={diceSpins} rolling={busy} />
                  <p className="muted mt-1">
                    {t('games.dealer')}: {dice[1]}
                  </p>
                </div>
              </div>
              <button
                className="btn btn-gold"
                disabled={busy}
                onClick={() => void playSimple('dice')}
              >
                {t('games.play')}
              </button>
            </div>
          )}

          {game === 'guess' && (
            <div className="space-y-4 text-center">
              <div
                className={`guess-orb${guessSpinning ? ' spinning' : ' reveal'}`}
                key={guessSpinning ? 'spin' : `n${guessShown}`}
              >
                {guessShown ?? '؟'}
              </div>
              <div className="flex flex-wrap gap-2 justify-center" dir="ltr">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button
                    key={n}
                    className={`btn pick-btn ${pick === n ? 'btn-gold' : 'btn-ghost'}`}
                    disabled={busy}
                    onClick={() => setPick(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <button
                className="btn btn-gold"
                disabled={busy}
                onClick={() => void playSimple('guess')}
              >
                {t('games.play')}
              </button>
            </div>
          )}

          {game === 'slots' && (
            <div className="space-y-4 text-center">
              <div className={`slot-machine${slotWin ? ' slot-win' : ''}`} dir="ltr">
                {reels.map((strip, i) => (
                  <div key={i} className="slot-reel" style={{ width: 'min(84px, 24vw)' }}>
                    <div
                      key={slotSpin}
                      className="slot-strip"
                      style={{
                        transform: reelOn
                          ? `translateY(-${(strip.length - 1) * 96}px)`
                          : 'translateY(0)',
                        transitionDelay: `${i * 180}ms`,
                      }}
                    >
                      {strip.map((symbol, j) => (
                        <div key={j} className="slot-cell">
                          {symbol}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <button
                className="btn btn-gold"
                disabled={busy}
                onClick={() => void playSimple('slots')}
              >
                {t('games.play')}
              </button>
            </div>
          )}

          {game === 'wheel' && (
            <div className="space-y-4 text-center">
              <div className="wheel-wrap" dir="ltr">
                <span className="wheel-pointer">▼</span>
                <div
                  className="wheel"
                  style={{ background: wheelBg, transform: `rotate(${wheelRot}deg)` }}
                >
                  {arcs.map((arc) => (
                    <span
                      key={arc.mult}
                      className="wheel-label"
                      style={{
                        transform: `rotate(${arc.center}deg) translateY(-104px) translateX(-50%)`,
                      }}
                    >
                      ×{arc.mult}
                    </span>
                  ))}
                  <span className="wheel-hub">♛</span>
                </div>
              </div>
              <p className="muted text-sm wheel-odds">
                {t('games.wheelOdds')}:{' '}
                {arcs
                  .map((arc) => `×${arc.mult} ${fmtNumber(arc.weight, i18n.language)}%`)
                  .join(' · ')}
              </p>
              <button
                className="btn btn-gold"
                disabled={busy}
                onClick={() => void playSimple('wheel')}
              >
                {t('games.play')}
              </button>
            </div>
          )}
        </div>

        {msg && (
          <p className="text-center font-semibold" role="status">
            {msg}
          </p>
        )}
        {balance < BETS[0] &&
          (refillDate === cairoDay() ? (
            <p className="text-center muted" role="status">
              {t('daily.claimed')}
            </p>
          ) : (
            <div className="text-center">
              <button className="btn btn-ghost" disabled={playing || busy} onClick={refill}>
                {t('games.topUp')}
              </button>
            </div>
          ))}
      </div>

      <SkillGames stats={skillStats} onFinish={settleSkill} />

      {history.length > 0 && (
        <section className="card">
          <h2 className="font-semibold mb-2">{t('games.history')}</h2>
          <ul className="space-y-1 text-sm">
            {history.map((r, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span>{t(`games.${r.game}`)}</span>
                <span className={r.payout >= r.bet ? 'ok' : 'error'}>
                  {r.score !== undefined ? `${r.score} ${t('games.score')} • ` : ''}
                  {r.payout >= r.bet ? `+${r.payout - r.bet}` : `-${r.bet}`} 🪙
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
