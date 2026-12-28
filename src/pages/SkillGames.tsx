import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  SKILL_DAILY_CAP,
  SKILL_GAMES,
  SKILL_REWARDED_ATTEMPTS,
  dodgeReward,
  mathReward,
  memoryReward,
  sequenceReward,
  typingReward,
  memoryScore,
  penaltyReward,
  penaltyShot,
  reactionReward,
  reactionScore,
  targetReward,
  todayKey,
  type SkillGameKey,
  type SkillStats,
} from '../lib/skillGames';

type Finish = (game: SkillGameKey, score: number, rawReward: number) => number;

const shuffle = <T,>(items: T[]) => {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
};

function useOnceFinish(onFinish: Finish) {
  const done = useRef(false);
  return {
    reset: () => {
      done.current = false;
    },
    finish: (game: SkillGameKey, score: number, reward: number) => {
      if (done.current) return 0;
      done.current = true;
      return onFinish(game, score, reward);
    },
  };
}

function Penalty({ onFinish }: { onFinish: Finish }) {
  const { t } = useTranslation();
  const once = useOnceFinish(onFinish);
  const [phase, setPhase] = useState<'idle' | 'aim' | 'shot' | 'done'>('idle');
  const [zone, setZone] = useState(4);
  const [keeper, setKeeper] = useState(4);
  const [power, setPower] = useState(0);
  const [results, setResults] = useState<string[]>([]);
  const [ball, setBall] = useState<{ zone: number; outcome: string } | null>(null);
  const [sweetShots, setSweetShots] = useState(0);
  const powerDir = useRef(1);
  const shotTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const goals = results.filter((r) => r === 'goal').length;

  useEffect(
    () => () => {
      if (shotTimer.current) clearTimeout(shotTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (phase !== 'aim') return;
    const keeperTimer = setInterval(() => setKeeper(Math.floor(Math.random() * 9)), 520);
    const powerTimer = setInterval(() => {
      setPower((p) => {
        const next = p + powerDir.current * 4;
        if (next >= 100) powerDir.current = -1;
        if (next <= 0) powerDir.current = 1;
        return Math.min(100, Math.max(0, next));
      });
    }, 35);
    return () => {
      clearInterval(keeperTimer);
      clearInterval(powerTimer);
    };
  }, [phase]);

  function start() {
    if (shotTimer.current) clearTimeout(shotTimer.current);
    once.reset();
    setResults([]);
    setSweetShots(0);
    setBall(null);
    setPower(0);
    powerDir.current = 1;
    setPhase('aim');
  }

  function shoot() {
    if (phase !== 'aim') return;
    const outcome = penaltyShot(zone, keeper, power);
    const sweet = power >= 55 && power <= 85 ? 1 : 0;
    const nextSweet = sweetShots + sweet;
    setSweetShots(nextSweet);
    const next = [...results, outcome];
    setBall({ zone, outcome });
    setResults(next);
    setPhase('shot');
    shotTimer.current = setTimeout(() => {
      if (next.length >= 5) {
        const scored = next.filter((r) => r === 'goal').length;
        once.finish('penalty', scored * 100 + nextSweet * 20, penaltyReward(scored, nextSweet));
        setPhase('done');
      } else {
        setBall(null);
        setPower(0);
        powerDir.current = 1;
        setPhase('aim');
      }
    }, 950);
  }

  return (
    <div className="skill-game">
      <p className="muted">{t('games.penaltyHint')}</p>
      <div className="skill-scorebar">
        <span>
          {t('games.shot')}:{' '}
          {Math.min(5, results.length + (phase === 'aim' || phase === 'shot' ? 1 : 0))}/5
        </span>
        <span>
          ⚽ {t('games.goals')}: {goals}
        </span>
        <span>{results.map((r) => (r === 'goal' ? '✅' : '❌')).join(' ')}</span>
      </div>
      <div className="goal-3d" dir="ltr">
        <div className="goal-net" aria-hidden="true" />
        {Array.from({ length: 9 }, (_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`${t('games.penalty')} ${i + 1}`}
            className={`goal-zone${zone === i ? ' picked' : ''}`}
            disabled={phase !== 'aim'}
            onClick={() => setZone(i)}
          >
            {keeper === i && (
              <span className={`keeper${phase === 'shot' ? ' diving' : ''}`}>🧤</span>
            )}
            {ball?.zone === i && <span className={`penalty-ball ${ball.outcome}`}>⚽</span>}
          </button>
        ))}
      </div>
      <div className="power-wrap" dir="ltr">
        <span>{t('games.power')}</span>
        <div className="power-track">
          <div className="power-fill" style={{ width: `${power}%` }} />
        </div>
        <strong>{power}%</strong>
      </div>
      {ball && <p className="skill-result">{t(`games.${ball.outcome}`)}</p>}
      {phase === 'aim' ? (
        <button className="btn btn-gold skill-main-btn" onClick={shoot}>
          {t('games.shoot')}
        </button>
      ) : (
        <button className="btn btn-gold skill-main-btn" disabled={phase === 'shot'} onClick={start}>
          {phase === 'done' ? t('games.again') : t('games.start')}
        </button>
      )}
    </div>
  );
}

interface TargetSpot {
  id: number;
  x: number;
  y: number;
  size: number;
}

function TargetHunt({ onFinish }: { onFinish: Finish }) {
  const { t } = useTranslation();
  const once = useOnceFinish(onFinish);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'done'>('idle');
  const [time, setTime] = useState(30);
  const [spot, setSpot] = useState<TargetSpot | null>(null);
  const [hits, setHits] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [misses, setMisses] = useState(0);
  const stateRef = useRef({ hits: 0, bestCombo: 0, misses: 0 });
  const nextId = useRef(0);
  const arenaRef = useRef<HTMLDivElement | null>(null);

  function place(currentHits: number) {
    nextId.current += 1;
    const size = Math.max(46, 78 - currentHits * 1.4);
    // The spot is the target centre, so keep it a half-target away from
    // every edge of the real arena instead of guessing percentages.
    const arena = arenaRef.current;
    const marginX = arena?.clientWidth ? ((size / 2 + 4) / arena.clientWidth) * 100 : 14;
    const marginY = arena?.clientHeight ? ((size / 2 + 4) / arena.clientHeight) * 100 : 16;
    const spanX = Math.max(0, 100 - marginX * 2);
    const spanY = Math.max(0, 100 - marginY * 2);
    setSpot({
      id: nextId.current,
      x: marginX + Math.random() * spanX,
      y: marginY + Math.random() * spanY,
      size,
    });
  }

  function start() {
    once.reset();
    stateRef.current = { hits: 0, bestCombo: 0, misses: 0 };
    setHits(0);
    setCombo(0);
    setBestCombo(0);
    setMisses(0);
    setTime(30);
    setPhase('playing');
    place(0);
  }

  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = setInterval(() => {
      setTime((left) => {
        const next = Math.max(0, Math.round((left - 0.1) * 10) / 10);
        if (next === 0) {
          const s = stateRef.current;
          once.finish(
            'target',
            Math.max(0, s.hits * 25 + s.bestCombo * 10 - s.misses * 5),
            targetReward(s.hits, s.bestCombo, s.misses),
          );
          setPhase('done');
          setSpot(null);
        }
        return next;
      });
    }, 100);
    return () => clearInterval(timer);
    // The finish callback is stable enough for one timed run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    if (phase !== 'playing' || !spot) return;
    const expiry = setTimeout(
      () => {
        setCombo(0);
        place(hits);
      },
      Math.max(620, 1250 - hits * 28),
    );
    return () => clearTimeout(expiry);
  }, [phase, spot, hits]);

  function hit(event: React.MouseEvent) {
    event.stopPropagation();
    if (phase !== 'playing') return;
    const nextHits = hits + 1;
    const nextCombo = combo + 1;
    const nextBest = Math.max(bestCombo, nextCombo);
    setHits(nextHits);
    setCombo(nextCombo);
    setBestCombo(nextBest);
    stateRef.current = { ...stateRef.current, hits: nextHits, bestCombo: nextBest };
    place(nextHits);
  }

  function miss() {
    if (phase !== 'playing') return;
    const nextMisses = misses + 1;
    setMisses(nextMisses);
    setCombo(0);
    stateRef.current = { ...stateRef.current, misses: nextMisses };
  }

  return (
    <div className="skill-game">
      <p className="muted">{t('games.targetHint')}</p>
      <div className="skill-scorebar">
        <span>
          ⏱️ {t('games.timeLeft')}: {time.toFixed(1)}
        </span>
        <span>
          🎯 {t('games.hits')}: {hits}
        </span>
        <span>
          🔥 {t('games.combo')}: {combo}
        </span>
        <span>
          ❌ {t('games.misses')}: {misses}
        </span>
      </div>
      <div className="target-arena" ref={arenaRef} onClick={miss} role="presentation">
        <div className="arena-floor" aria-hidden="true" />
        {spot && phase === 'playing' && (
          <button
            key={spot.id}
            type="button"
            aria-label={t('games.target')}
            className="hunt-target"
            style={{ left: `${spot.x}%`, top: `${spot.y}%`, width: spot.size, height: spot.size }}
            onClick={hit}
          >
            🎯
          </button>
        )}
        {phase !== 'playing' && <span className="arena-idle">🎯</span>}
      </div>
      <button
        className="btn btn-gold skill-main-btn"
        disabled={phase === 'playing'}
        onClick={start}
      >
        {phase === 'done' ? t('games.again') : t('games.start')}
      </button>
    </div>
  );
}

const MEMORY_ICONS = ['👑', '💎', '⚔️', '🐉', '🌙', '🔥'];

function MemoryCards({ onFinish }: { onFinish: Finish }) {
  const { t } = useTranslation();
  const once = useOnceFinish(onFinish);
  const [deck, setDeck] = useState<string[]>([]);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [locked, setLocked] = useState(false);
  const startedAt = useRef(0);
  const flipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deckRun = useRef(0);

  useEffect(
    () => () => {
      deckRun.current += 1;
      if (flipTimer.current) clearTimeout(flipTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!deck.length || matched.length === MEMORY_ICONS.length) return;
    const timer = setInterval(
      () => setSeconds(Math.floor((Date.now() - startedAt.current) / 1000)),
      500,
    );
    return () => clearInterval(timer);
  }, [deck.length, matched.length]);

  function start() {
    if (locked) return;
    deckRun.current += 1;
    if (flipTimer.current) clearTimeout(flipTimer.current);
    once.reset();
    setDeck(shuffle([...MEMORY_ICONS, ...MEMORY_ICONS]));
    setOpen([]);
    setMatched([]);
    setMoves(0);
    setSeconds(0);
    setLocked(false);
    startedAt.current = Date.now();
  }

  function flip(index: number) {
    if (locked || open.includes(index) || matched.includes(deck[index])) return;
    const nextOpen = [...open, index];
    setOpen(nextOpen);
    if (nextOpen.length < 2) return;
    const nextMoves = moves + 1;
    setMoves(nextMoves);
    setLocked(true);
    const [a, b] = nextOpen;
    const run = deckRun.current;
    flipTimer.current = setTimeout(() => {
      if (run !== deckRun.current) return;
      if (deck[a] === deck[b]) {
        const nextMatched = [...matched, deck[a]];
        setMatched(nextMatched);
        if (nextMatched.length === MEMORY_ICONS.length) {
          const elapsed = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
          setSeconds(elapsed);
          once.finish('memory', memoryScore(nextMoves, elapsed), memoryReward(nextMoves, elapsed));
        }
      }
      setOpen([]);
      setLocked(false);
    }, 620);
  }

  const done = deck.length > 0 && matched.length === MEMORY_ICONS.length;
  return (
    <div className="skill-game">
      <p className="muted">{t('games.memoryHint')}</p>
      <div className="skill-scorebar">
        <span>
          🃏 {t('games.moves')}: {moves}
        </span>
        <span>
          ✅ {t('games.pairs')}: {matched.length}/6
        </span>
        <span>
          ⏱️ {seconds} {t('games.seconds')}
        </span>
      </div>
      <div className="memory-grid" dir="ltr">
        {(deck.length ? deck : Array(12).fill('♛')).map((icon, i) => {
          const faceUp = open.includes(i) || matched.includes(icon);
          return (
            <button
              key={i}
              type="button"
              aria-label={`${t('games.memory')} ${i + 1}`}
              className={`memory-card${faceUp ? ' face-up' : ''}${matched.includes(icon) ? ' matched' : ''}`}
              disabled={!deck.length || done}
              onClick={() => flip(i)}
            >
              <span className="memory-card-inner">
                <span className="memory-face memory-front">{icon}</span>
                <span className="memory-face memory-back">♛</span>
              </span>
            </button>
          );
        })}
      </div>
      <button className="btn btn-gold skill-main-btn" disabled={locked} onClick={start}>
        {deck.length ? t('games.again') : t('games.start')}
      </button>
    </div>
  );
}

function Reaction({ onFinish }: { onFinish: Finish }) {
  const { t } = useTranslation();
  const once = useOnceFinish(onFinish);
  const [phase, setPhase] = useState<'idle' | 'waiting' | 'ready' | 'done'>('idle');
  const [times, setTimes] = useState<number[]>([]);
  const [note, setNote] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readyAt = useRef(0);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function arm(current: number[]) {
    setPhase('waiting');
    setNote(t('games.waitSignal'));
    timer.current = setTimeout(
      () => {
        readyAt.current = performance.now();
        setPhase('ready');
        setNote(t('games.tapNow'));
      },
      1200 + Math.random() * 2200,
    );
    setTimes(current);
  }

  function start() {
    once.reset();
    arm([]);
  }

  function tap() {
    if (phase === 'waiting') {
      if (timer.current) clearTimeout(timer.current);
      setNote(t('games.tooSoon'));
      setPhase('idle');
      return;
    }
    if (phase !== 'ready') return;
    const ms = Math.max(1, Math.round(performance.now() - readyAt.current));
    const next = [...times, ms];
    setTimes(next);
    if (next.length >= 3) {
      const best = Math.min(...next);
      const average = Math.round(next.reduce((a, b) => a + b, 0) / next.length);
      once.finish('reaction', reactionScore(best, average), reactionReward(best, average));
      setPhase('done');
      setNote('');
    } else {
      arm(next);
    }
  }

  const best = times.length ? Math.min(...times) : 0;
  const average = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
  return (
    <div className="skill-game">
      <p className="muted">{t('games.reactionHint')}</p>
      <div className="skill-scorebar">
        <span>
          {t('games.round')}:{' '}
          {Math.min(3, times.length + (phase === 'waiting' || phase === 'ready' ? 1 : 0))}/3
        </span>
        <span>
          ⚡ {t('games.bestMs')}: {best || '—'}ms
        </span>
        <span>
          {t('games.averageMs')}: {average || '—'}ms
        </span>
      </div>
      <button
        type="button"
        className={`reaction-pad ${phase}`}
        onClick={tap}
        disabled={phase === 'idle' || phase === 'done'}
      >
        <span>{phase === 'ready' ? '⚡' : phase === 'waiting' ? '👀' : '🏁'}</span>
        <strong>{note || t('games.reaction')}</strong>
        {times.length > 0 && <small dir="ltr">{times.map((ms) => `${ms}ms`).join(' • ')}</small>}
      </button>
      <button
        className="btn btn-gold skill-main-btn"
        disabled={phase === 'waiting' || phase === 'ready'}
        onClick={start}
      >
        {phase === 'done' || times.length ? t('games.again') : t('games.start')}
      </button>
    </div>
  );
}

interface RunnerItem {
  id: number;
  lane: number;
  y: number;
  crown: boolean;
}

function Dodge({ onFinish }: { onFinish: Finish }) {
  const { t } = useTranslation();
  const once = useOnceFinish(onFinish);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'done'>('idle');
  const [lane, setLane] = useState(1);
  const [items, setItems] = useState<RunnerItem[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [crowns, setCrowns] = useState(0);
  const [crashed, setCrashed] = useState(false);
  const runRef = useRef({
    lane: 1,
    items: [] as RunnerItem[],
    seconds: 0,
    crowns: 0,
    spawn: 0,
    id: 0,
  });

  function finish(crash: boolean) {
    const run = runRef.current;
    setCrashed(crash);
    setPhase('done');
    once.finish(
      'dodge',
      Math.round(run.seconds * 10 + run.crowns * 50),
      dodgeReward(run.seconds, run.crowns),
    );
  }

  function start() {
    once.reset();
    runRef.current = { lane: 1, items: [], seconds: 0, crowns: 0, spawn: 0, id: 0 };
    setLane(1);
    setItems([]);
    setSeconds(0);
    setCrowns(0);
    setCrashed(false);
    setPhase('playing');
  }

  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = setInterval(() => {
      const run = runRef.current;
      run.seconds = Math.round((run.seconds + 0.05) * 100) / 100;
      run.spawn -= 0.05;
      if (run.spawn <= 0) {
        run.id += 1;
        run.items = [
          ...run.items,
          {
            id: run.id,
            lane: Math.floor(Math.random() * 3),
            y: -8,
            crown: Math.random() < 0.28,
          },
        ];
        run.spawn = Math.max(0.38, 0.78 - run.seconds * 0.012);
      }
      const speed = 2.1 + run.seconds * 0.09;
      let hit = false;
      run.items = run.items
        .map((item) => ({ ...item, y: item.y + speed }))
        .filter((item) => {
          if (item.y > 104) return false;
          if (item.lane === run.lane && item.y >= 76 && item.y <= 94) {
            if (item.crown) {
              run.crowns += 1;
              return false;
            }
            hit = true;
            return false;
          }
          return true;
        });
      setItems(run.items);
      setSeconds(run.seconds);
      setCrowns(run.crowns);
      if (hit) finish(true);
      else if (run.seconds >= 45) finish(false);
    }, 50);
    return () => clearInterval(timer);
    // One interval drives the whole run through runRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  function move(nextLane: number) {
    const clamped = Math.min(2, Math.max(0, nextLane));
    runRef.current.lane = clamped;
    setLane(clamped);
  }

  return (
    <div className="skill-game">
      <p className="muted">{t('games.dodgeHint')}</p>
      <div className="skill-scorebar">
        <span>
          ⏱️ {seconds.toFixed(1)} {t('games.seconds')}
        </span>
        <span>
          👑 {t('games.crowns')}: {crowns}
        </span>
        {phase === 'done' && (
          <span>{crashed ? `💥 ${t('games.crash')}` : `🏆 ${t('games.survived')}`}</span>
        )}
      </div>
      <div className="dodge-track" dir="ltr">
        {[0, 1, 2].map((i) => (
          <button
            key={i}
            type="button"
            aria-label={`${t('games.dodge')} ${i + 1}`}
            className="dodge-lane"
            onClick={() => move(i)}
          />
        ))}
        {items.map((item) => (
          <span
            key={item.id}
            className={`runner-item${item.crown ? ' crown-item' : ''}`}
            style={{ left: `${item.lane * 33.333 + 16.666}%`, top: `${item.y}%` }}
          >
            {item.crown ? '👑' : '🪨'}
          </span>
        ))}
        <span className="runner-hero" style={{ left: `${lane * 33.333 + 16.666}%` }}>
          🏃
        </span>
      </div>
      <div className="dodge-controls" dir="ltr">
        <button
          className="btn btn-ghost"
          disabled={phase !== 'playing'}
          onClick={() => move(lane - 1)}
        >
          ◀ {t('games.left')}
        </button>
        <button className="btn btn-gold" disabled={phase === 'playing'} onClick={start}>
          {phase === 'done' ? t('games.again') : t('games.start')}
        </button>
        <button
          className="btn btn-ghost"
          disabled={phase !== 'playing'}
          onClick={() => move(lane + 1)}
        >
          {t('games.right')} ▶
        </button>
      </div>
    </div>
  );
}


function MathSprint({ onFinish }: { onFinish: Finish }) {
  const { t } = useTranslation();
  const once = useOnceFinish(onFinish);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'done'>('idle');
  const [q, setQ] = useState<{ a: number; b: number; op: string; answer: number } | null>(null);
  const [value, setValue] = useState('');
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [left, setLeft] = useState(45);
  const state = useRef({ correct: 0, wrong: 0 });

  function nextQuestion() {
    const ops = ['+', '-', '×'];
    const op = ops[Math.floor(Math.random() * ops.length)];
    const a = 2 + Math.floor(Math.random() * (op === '×' ? 11 : 48));
    const b = 2 + Math.floor(Math.random() * (op === '×' ? 11 : 48));
    const answer = op === '+' ? a + b : op === '-' ? a - b : a * b;
    setQ({ a, b, op, answer });
    setValue('');
  }
  function start() {
    once.reset();
    state.current = { correct: 0, wrong: 0 };
    setCorrect(0);
    setWrong(0);
    setLeft(45);
    nextQuestion();
    setPhase('playing');
  }
  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = setInterval(() => setLeft((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(timer);
  }, [phase]);
  useEffect(() => {
    if (phase === 'playing' && left === 0) {
      const { correct: c, wrong: w } = state.current;
      once.finish('math', Math.max(0, c * 40 - w * 15), mathReward(c, w, 45));
      setPhase('done');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, phase]);
  function submit() {
    if (phase !== 'playing' || !q || value.trim() === '') return;
    if (Number(value) === q.answer) {
      state.current.correct += 1;
      setCorrect(state.current.correct);
    } else {
      state.current.wrong += 1;
      setWrong(state.current.wrong);
    }
    nextQuestion();
  }
  return (
    <div className="skill-game">
      <p className="muted">{t('games.mathHint')}</p>
      <div className="skill-scorebar">
        <span>⏱️ {left}</span>
        <span>✅ {t('games.correct')}: {correct}</span>
        <span>❌ {t('games.wrong')}: {wrong}</span>
      </div>
      {phase === 'playing' && q && (
        <div className="flex gap-2 items-center justify-center flex-wrap" dir="ltr">
          <strong className="text-2xl">{q.a} {q.op} {q.b} =</strong>
          <input
            className="input w-28 text-center"
            inputMode="numeric"
            aria-label={t('games.answer')}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
          <button className="btn btn-gold" onClick={submit}>✓</button>
        </div>
      )}
      <button className="btn btn-gold" disabled={phase === 'playing'} onClick={start}>
        {phase === 'done' ? t('games.again') : t('games.start')}
      </button>
    </div>
  );
}

const SEQUENCE_COLORS = ['🔴', '🟢', '🔵', '🟡'];

function ColourSequence({ onFinish }: { onFinish: Finish }) {
  const { t } = useTranslation();
  const once = useOnceFinish(onFinish);
  const [phase, setPhase] = useState<'idle' | 'watch' | 'play' | 'done'>('idle');
  const [sequence, setSequence] = useState<number[]>([]);
  const [shown, setShown] = useState(-1);
  const [step, setStep] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const run = useRef({ sequence: [] as number[], mistakes: 0 });

  function playSequence(seq: number[]) {
    setPhase('watch');
    setStep(0);
    seq.forEach((colour, i) => {
      setTimeout(() => setShown(colour), 500 * (i + 1));
      setTimeout(() => setShown(-1), 500 * (i + 1) + 320);
    });
    setTimeout(() => setPhase('play'), 500 * seq.length + 550);
  }
  function start() {
    once.reset();
    run.current = { sequence: [Math.floor(Math.random() * 4)], mistakes: 0 };
    setMistakes(0);
    setSequence(run.current.sequence);
    playSequence(run.current.sequence);
  }
  function finish() {
    const level = Math.max(0, run.current.sequence.length - 1);
    once.finish('sequence', Math.max(0, level * 80 - run.current.mistakes * 20),
      sequenceReward(level, run.current.mistakes));
    setPhase('done');
  }
  function press(colour: number) {
    if (phase !== 'play') return;
    if (colour !== run.current.sequence[step]) {
      run.current.mistakes += 1;
      setMistakes(run.current.mistakes);
      if (run.current.mistakes >= 3) finish();
      else playSequence(run.current.sequence);
      return;
    }
    if (step + 1 === run.current.sequence.length) {
      if (run.current.sequence.length >= 10) {
        run.current.sequence = [...run.current.sequence, colour];
        finish();
        return;
      }
      run.current.sequence = [...run.current.sequence, Math.floor(Math.random() * 4)];
      setSequence(run.current.sequence);
      playSequence(run.current.sequence);
    } else {
      setStep(step + 1);
    }
  }
  return (
    <div className="skill-game">
      <p className="muted">{t('games.sequenceHint')}</p>
      <div className="skill-scorebar">
        <span>{t('games.level')}: {Math.max(0, sequence.length - 1)}</span>
        <span>❌ {mistakes}/3</span>
        <span>{phase === 'watch' ? t('games.watch') : phase === 'play' ? t('games.yourTurn') : ''}</span>
      </div>
      <div className="flex gap-3 justify-center" dir="ltr">
        {SEQUENCE_COLORS.map((icon, i) => (
          <button
            key={icon}
            type="button"
            aria-label={`${t('games.sequence')} ${i + 1}`}
            className={`btn ${shown === i ? 'btn-gold' : 'btn-ghost'} text-3xl`}
            disabled={phase !== 'play'}
            onClick={() => press(i)}
          >
            {icon}
          </button>
        ))}
      </div>
      <button className="btn btn-gold" disabled={phase === 'watch' || phase === 'play'} onClick={start}>
        {phase === 'done' ? t('games.again') : t('games.start')}
      </button>
    </div>
  );
}

const TYPING_WORDS = ['مملكة', 'ألفا', 'بطل', 'نقاط', 'قسم', 'رتبة', 'أسطورة', 'تحدي', 'فوز', 'ملك', 'نجم', 'سيف'];

function FastTyping({ onFinish }: { onFinish: Finish }) {
  const { t } = useTranslation();
  const once = useOnceFinish(onFinish);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'done'>('idle');
  const [words, setWords] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [value, setValue] = useState('');
  const [typos, setTypos] = useState(0);
  const startedAt = useRef(0);
  const typoCount = useRef(0);

  function start() {
    once.reset();
    typoCount.current = 0;
    setTypos(0);
    setWords(shuffle(TYPING_WORDS).slice(0, 10));
    setIndex(0);
    setValue('');
    startedAt.current = Date.now();
    setPhase('playing');
  }
  function change(next: string) {
    const word = words[index] ?? '';
    if (next.length > value.length && !word.startsWith(next)) {
      typoCount.current += 1;
      setTypos(typoCount.current);
    }
    setValue(next);
    if (next === word) {
      if (index + 1 >= words.length) {
        const seconds = Math.max(1, (Date.now() - startedAt.current) / 1000);
        once.finish('typing', Math.max(0, words.length * 50 - typoCount.current * 5),
          typingReward(words.length, typoCount.current, seconds));
        setPhase('done');
      } else {
        setIndex(index + 1);
        setValue('');
      }
    }
  }
  return (
    <div className="skill-game">
      <p className="muted">{t('games.typingHint')}</p>
      <div className="skill-scorebar">
        <span>{t('games.words')}: {index}/10</span>
        <span>❌ {typos}</span>
      </div>
      {phase === 'playing' && (
        <div className="space-y-2 text-center">
          <p className="text-3xl font-bold">{words[index]}</p>
          <input
            className="input w-56 text-center"
            aria-label={t('games.typeWord')}
            placeholder={t('games.typeWord')}
            value={value}
            onChange={(e) => change(e.target.value)}
          />
        </div>
      )}
      <button className="btn btn-gold" disabled={phase === 'playing'} onClick={start}>
        {phase === 'done' ? t('games.again') : t('games.start')}
      </button>
    </div>
  );
}

export default function SkillGames({ stats, onFinish }: { stats: SkillStats; onFinish: Finish }) {
  const { t } = useTranslation();
  const [game, setGame] = useState<SkillGameKey>('penalty');
  const today = todayKey();
  const earned = stats.date === today ? stats.earnedToday : 0;
  const attempts = stats.date === today ? stats.attemptsToday : {};
  const board = useMemo(
    () =>
      SKILL_GAMES.map((key) => ({ key, best: stats.best[key] ?? 0 })).sort(
        (a, b) => b.best - a.best,
      ),
    [stats.best],
  );

  return (
    <section className="card skill-section">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold brand">{t('games.skillTitle')}</h2>
          <p className="muted">{t('games.skillNote')}</p>
        </div>
        <div className="skill-wallet">
          <span>
            {t('games.earnedToday')}:{' '}
            <strong>
              {earned}/{SKILL_DAILY_CAP}
            </strong>{' '}
            🪙
          </span>
          <span>
            {t('games.attemptsLeft')}:{' '}
            <strong>{Math.max(0, SKILL_REWARDED_ATTEMPTS - (attempts[game] ?? 0))}</strong>
          </span>
        </div>
      </div>

      <div className="game-tabs mt-4">
        {SKILL_GAMES.map((key) => (
          <button
            key={key}
            className={`btn ${game === key ? 'btn-gold' : 'btn-ghost'}`}
            onClick={() => setGame(key)}
          >
            {t(`games.${key}`)}
            {stats.best[key] ? (
              <small>
                • {t('games.best')} {stats.best[key]}
              </small>
            ) : null}
          </button>
        ))}
      </div>

      <div className="games-stage skill-stage mt-4">
        <div className="games-felt" aria-hidden="true" />
        {game === 'penalty' && <Penalty onFinish={onFinish} />}
        {game === 'target' && <TargetHunt onFinish={onFinish} />}
        {game === 'memory' && <MemoryCards onFinish={onFinish} />}
        {game === 'reaction' && <Reaction onFinish={onFinish} />}
        {game === 'dodge' && <Dodge onFinish={onFinish} />}
        {game === 'math' && <MathSprint onFinish={onFinish} />}
        {game === 'sequence' && <ColourSequence onFinish={onFinish} />}
        {game === 'typing' && <FastTyping onFinish={onFinish} />}
      </div>

      <div className="skill-lists">
        <div>
          <h3 className="font-semibold mb-2">🏆 {t('games.leaderboard')}</h3>
          <ol className="space-y-1 text-sm">
            {board.map((row, i) => (
              <li key={row.key} className="skill-board-row">
                <span>
                  {i + 1}. {t(`games.${row.key}`)}
                </span>
                <strong>
                  {row.best || '—'} {t('games.score')}
                </strong>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h3 className="font-semibold mb-2">{t('games.recentSkill')}</h3>
          {stats.records.length ? (
            <ul className="space-y-1 text-sm">
              {stats.records.slice(0, 6).map((record, i) => (
                <li key={`${record.at}-${i}`} className="skill-board-row">
                  <span>
                    {t(`games.${record.game}`)} • {record.score} {t('games.score')}
                  </span>
                  <strong className={record.reward ? 'ok' : 'muted'}>
                    {record.reward ? `+${record.reward} 🪙` : t('games.practice')}
                  </strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted text-sm">{t('games.noSkillYet')}</p>
          )}
        </div>
      </div>
    </section>
  );
}
