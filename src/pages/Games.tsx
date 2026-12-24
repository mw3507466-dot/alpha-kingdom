import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAuth } from '../features/auth/AuthContext';
import { fmtNumber } from '../lib/format';
import {
  BETS,
  SLOT_SYMBOLS,
  WHEEL,
  blackjackPayout,
  dicePayout,
  drawCard,
  guessPayout,
  handValue,
  slotsPayout,
  wheelPayout,
  type Card,
} from '../lib/games';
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

const GAMES: GameKey[] = ['blackjack', 'dice', 'guess', 'slots', 'wheel'];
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

// Where each die value sits on the cube, and how to turn the cube to show it.
const DIE_TURNS: Record<number, string> = {
  1: 'rotateX(0deg) rotateY(0deg)',
  2: 'rotateX(90deg) rotateY(0deg)',
  3: 'rotateX(0deg) rotateY(-90deg)',
  4: 'rotateX(0deg) rotateY(90deg)',
  5: 'rotateX(-90deg) rotateY(0deg)',
  6: 'rotateX(0deg) rotateY(180deg)',
};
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
            transform: `rotateX(${spins * 720}deg) rotateY(${spins * 540}deg) ${DIE_TURNS[value]}`,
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

// Gold sparks and a flying amount when a round pays out.
function WinFx({ amount, fxKey }: { amount: number; fxKey: number }) {
  const sparks = useMemo(
    () =>
      Array.from({ length: 20 }, (_, i) => {
        const angle = (i / 20) * Math.PI * 2 + ((fxKey + i * 37) % 40) / 100;
        const dist = 90 + Math.random() * 130;
        return {
          dx: `${Math.cos(angle) * dist}px`,
          dy: `${Math.sin(angle) * dist - 40}px`,
          icon: ['✨', '🪙', '⭐', '👑'][i % 4],
          delay: `${Math.random() * 160}ms`,
        };
      }),
    [fxKey],
  );
  return (
    <div className="fx-layer" key={fxKey} aria-hidden="true">
      {sparks.map((s, i) => (
        <span
          key={i}
          className="fx-spark"
          style={{ '--dx': s.dx, '--dy': s.dy, animationDelay: s.delay } as React.CSSProperties}
        >
          {s.icon}
        </span>
      ))}
      <span className="fx-amount">+{amount} 🪙</span>
    </div>
  );
}

export default function Games() {
  const { t, i18n } = useTranslation();
  const { session } = useAuth();
  const storeKey = `ak-games-${session?.user.id ?? 'guest'}`;
  const [game, setGame] = useState<GameKey>('blackjack');
  const [bet, setBet] = useState(10);
  const [balance, setBalance] = useState(100);
  const [history, setHistory] = useState<Result[]>([]);
  const [skillStats, setSkillStats] = useState<SkillStats>(() => emptySkillStats());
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
  const [slotWin, setSlotWin] = useState(false);
  const [wheelRot, setWheelRot] = useState(0);
  const [guessShown, setGuessShown] = useState<number | null>(null);
  const [guessSpinning, setGuessSpinning] = useState(false);
  const [fx, setFx] = useState<{ amount: number; key: number } | null>(null);
  const [shake, setShake] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) ?? 'null') as {
        balance: number;
        history: Result[];
        skillStats?: SkillStats;
      } | null;
      if (saved) {
        setBalance(saved.balance);
        setHistory(saved.history ?? []);
        if (saved.skillStats) setSkillStats(saved.skillStats);
      }
    } catch {
      /* fresh start */
    }
    if (session) {
      supabase
        .from('wallets')
        .select('balance')
        .eq('user_id', session.user.id)
        .single()
        .then(
          ({ data }) => {
            if (data) setBalance(Number(data.balance));
          },
          () => undefined,
        );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey]);

  function save(nextBalance: number, nextHistory: Result[], nextSkill = skillStats) {
    setBalance(nextBalance);
    setHistory(nextHistory);
    setSkillStats(nextSkill);
    try {
      localStorage.setItem(
        storeKey,
        JSON.stringify({ balance: nextBalance, history: nextHistory, skillStats: nextSkill }),
      );
    } catch {
      /* private mode */
    }
  }

  // Settle one round: local balance always moves; the wallet syncs when the
  // database is ready, and a failed sync never blocks the game.
  async function settle(key: GameKey, payout: number) {
    const next = balance - bet + payout;
    const entry: Result = { game: key, bet, payout, at: new Date().toISOString() };
    save(next, [entry, ...history].slice(0, 20));
    setMsg(
      payout > bet
        ? t('games.won', { amount: payout - bet })
        : payout === bet
          ? t('games.draw')
          : t('games.lost', { amount: bet }),
    );
    if (payout > bet) setFx({ amount: payout - bet, key: Date.now() });
    if (payout === 0) {
      setShake(true);
      setTimeout(() => setShake(false), 500);
    }
    if (session) {
      const { data } = await supabase
        .rpc('settle_game', { p_game: key, p_bet: bet, p_payout: payout })
        .then(
          (r) => r,
          () => ({ data: null }),
        );
      if (typeof data === 'number') save(data, [entry, ...history].slice(0, 20));
    }
  }

  // Skill rewards follow performance, with a daily cap in finishSkillRun.
  function settleSkill(game: SkillGameKey, score: number, rawReward: number) {
    const finished = finishSkillRun(skillStats, game, score, rawReward);
    const entry: Result = {
      game,
      bet: 0,
      payout: finished.reward,
      score,
      at: new Date().toISOString(),
    };
    const nextHistory = [entry, ...history].slice(0, 30);
    save(balance + finished.reward, nextHistory, finished.stats);
    setMsg(
      finished.reward > 0
        ? t('games.skillWon', { amount: finished.reward, score })
        : t('games.skillPractice', { score }),
    );
    if (finished.reward > 0) setFx({ amount: finished.reward, key: Date.now() });
    if (session && finished.reward > 0) {
      void supabase
        .rpc('settle_skill_game', { p_game: game, p_score: score, p_reward: finished.reward })
        .then(
          ({ data }) => {
            if (typeof data === 'number') save(data, nextHistory, finished.stats);
          },
          () => undefined,
        );
    }
    return finished.reward;
  }

  function canBet() {
    if (bet > balance) {
      setMsg(t('games.noBalance'));
      return false;
    }
    return true;
  }

  function startBlackjack() {
    if (!canBet() || busy) return;
    setRound((r) => r + 1);
    setPlayer([drawCard(), drawCard()]);
    setDealer([drawCard(), drawCard()]);
    setPlaying(true);
    setMsg('');
    setFx(null);
  }

  async function stand(cards = player) {
    const house = [...dealer];
    while (handValue(house) < 17) house.push(drawCard());
    setDealer(house);
    setPlaying(false); // flips the dealer's hidden card over
    setBusy(true);
    await wait(750);
    await settle('blackjack', blackjackPayout(cards, house, bet));
    setBusy(false);
  }

  function hit() {
    if (busy) return;
    const cards = [...player, drawCard()];
    setPlayer(cards);
    if (handValue(cards) >= 21) void stand(cards);
  }

  async function playSimple(key: GameKey) {
    if (!canBet() || busy) return;
    setBusy(true);
    setMsg('');
    setFx(null);
    setSlotWin(false);
    let payout = 0;
    let sceneMs = 1000;
    if (key === 'dice') {
      const mine = 1 + Math.floor(Math.random() * 6);
      const house = 1 + Math.floor(Math.random() * 6);
      setDice([mine, house]);
      setDiceSpins((s) => s + 1);
      payout = dicePayout(mine, house, bet);
      sceneMs = 1050;
    } else if (key === 'guess') {
      const rolled = 1 + Math.floor(Math.random() * 10);
      setGuessSpinning(true);
      const cycler = setInterval(() => setGuessShown(1 + Math.floor(Math.random() * 10)), 90);
      await wait(950);
      clearInterval(cycler);
      setGuessSpinning(false);
      setGuessShown(rolled);
      payout = guessPayout(pick, rolled, bet);
      sceneMs = 350;
    } else if (key === 'slots') {
      const final = [0, 1, 2].map(
        () => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)],
      );
      // Each reel is a strip of symbols that rolls down to its result.
      setReels(
        final.map((symbol) => [
          symbol,
          ...Array.from(
            { length: 9 },
            () => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)],
          ),
          symbol,
        ]),
      );
      setReelOn(false);
      requestAnimationFrame(() => requestAnimationFrame(() => setReelOn(true)));
      payout = slotsPayout(final, bet);
      sceneMs = 1500;
      setTimeout(() => setSlotWin(payout > bet), reducedMotion() ? 0 : 1350);
    } else if (key === 'wheel') {
      const index = Math.floor(Math.random() * WHEEL.length);
      setWheelRot((rot) => {
        const turns = Math.ceil(rot / 360) + 5;
        return turns * 360 - index * (360 / WHEEL.length);
      });
      payout = wheelPayout(index, bet);
      sceneMs = 1800;
    }
    await wait(sceneMs);
    await settle(key, payout);
    setBusy(false);
  }

  const wheelBg = `conic-gradient(${WHEEL.map(
    (_, i) => `${i % 2 ? '#171204' : '#8a6a14'} ${i * 30}deg ${(i + 1) * 30}deg`,
  ).join(', ')})`;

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

      <div className="flex flex-wrap gap-2">
        {GAMES.map((g) => (
          <button
            key={g}
            className={`btn ${game === g ? 'btn-gold' : 'btn-ghost'}`}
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

        <div className={`casino-stage${shake ? ' stage-shake' : ''}`}>
          <div className="casino-felt" aria-hidden="true" />
          {fx && <WinFx amount={fx.amount} fxKey={fx.key} />}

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
                  <div key={i} className="slot-reel">
                    <div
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
                  {WHEEL.map((mult, i) => (
                    <span
                      key={i}
                      className="wheel-label"
                      style={{
                        transform: `rotate(${i * 30 + 15}deg) translateY(-104px) translateX(-50%)`,
                      }}
                    >
                      ×{mult}
                    </span>
                  ))}
                  <span className="wheel-hub">♛</span>
                </div>
              </div>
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
        {balance < BETS[0] && (
          <div className="text-center">
            <button className="btn btn-ghost" onClick={() => save(100, history)}>
              {t('games.topUp')}
            </button>
          </div>
        )}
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
