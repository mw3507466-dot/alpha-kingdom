import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAuth } from '../features/auth/AuthContext';
import { fmtNumber } from '../lib/format';
import {
  BETS, SLOT_SYMBOLS, WHEEL, blackjackPayout, dicePayout, drawCard,
  guessPayout, handValue, slotsPayout, wheelPayout, type Card,
} from '../lib/games';

type GameKey = 'blackjack' | 'dice' | 'guess' | 'slots' | 'wheel';
interface Result { game: GameKey; bet: number; payout: number; at: string }

const GAMES: GameKey[] = ['blackjack', 'dice', 'guess', 'slots', 'wheel'];

export default function Games() {
  const { t, i18n } = useTranslation();
  const { session } = useAuth();
  const storeKey = `ak-games-${session?.user.id ?? 'guest'}`;
  const [game, setGame] = useState<GameKey>('blackjack');
  const [bet, setBet] = useState(10);
  const [balance, setBalance] = useState(100);
  const [history, setHistory] = useState<Result[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  // blackjack state
  const [player, setPlayer] = useState<Card[]>([]);
  const [dealer, setDealer] = useState<Card[]>([]);
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useState('');

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) ?? 'null') as
        | { balance: number; history: Result[] } | null;
      if (saved) { setBalance(saved.balance); setHistory(saved.history ?? []); }
    } catch { /* fresh start */ }
    if (session) {
      supabase.from('wallets').select('balance').eq('user_id', session.user.id).single()
        .then(({ data }) => { if (data) setBalance(Number(data.balance)); }, () => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey]);

  function save(nextBalance: number, nextHistory: Result[]) {
    setBalance(nextBalance);
    setHistory(nextHistory);
    try { localStorage.setItem(storeKey, JSON.stringify({ balance: nextBalance, history: nextHistory })); }
    catch { /* private mode */ }
  }

  // Settle one round: local balance always moves; the wallet syncs when the
  // database is ready, and a failed sync never blocks the game.
  async function settle(key: GameKey, payout: number) {
    const next = balance - bet + payout;
    const entry: Result = { game: key, bet, payout, at: new Date().toISOString() };
    save(next, [entry, ...history].slice(0, 20));
    setMsg(payout > bet ? t('games.won', { amount: payout - bet })
      : payout === bet ? t('games.draw') : t('games.lost', { amount: bet }));
    if (session) {
      const { data } = await supabase
        .rpc('settle_game', { p_game: key, p_bet: bet, p_payout: payout })
        .then((r) => r, () => ({ data: null }));
      if (typeof data === 'number') save(data, [entry, ...history].slice(0, 20));
    }
  }

  function canBet() {
    if (bet > balance) { setMsg(t('games.noBalance')); return false; }
    return true;
  }

  function startBlackjack() {
    if (!canBet()) return;
    setPlayer([drawCard(), drawCard()]);
    setDealer([drawCard(), drawCard()]);
    setPlaying(true);
    setMsg('');
    setView('');
  }

  async function stand(cards = player) {
    const house = [...dealer];
    while (handValue(house) < 17) house.push(drawCard());
    setDealer(house);
    setPlaying(false);
    setBusy(true);
    await settle('blackjack', blackjackPayout(cards, house, bet));
    setBusy(false);
  }

  function hit() {
    const cards = [...player, drawCard()];
    setPlayer(cards);
    if (handValue(cards) >= 21) void stand(cards);
  }

  async function playSimple(key: GameKey) {
    if (!canBet() || busy) return;
    setBusy(true);
    let payout = 0;
    if (key === 'dice') {
      const mine = 1 + Math.floor(Math.random() * 6);
      const house = 1 + Math.floor(Math.random() * 6);
      setView(`🎲 ${mine} × ${house}`);
      payout = dicePayout(mine, house, bet);
    } else if (key === 'guess') {
      const rolled = 1 + Math.floor(Math.random() * 10);
      setView(`🎯 ${rolled}`);
      payout = guessPayout(pick, rolled, bet);
    } else if (key === 'slots') {
      const reels = [0, 1, 2].map(() => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)]);
      setView(reels.join(' '));
      payout = slotsPayout(reels, bet);
    } else if (key === 'wheel') {
      const index = Math.floor(Math.random() * WHEEL.length);
      setView(`🎡 ×${WHEEL[index]}`);
      payout = wheelPayout(index, bet);
    }
    await settle(key, payout);
    setBusy(false);
  }

  const [pick, setPick] = useState(7);
  const card = (c: Card) => `${c.rank}${c.suit}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold brand">{t('games.title')}</h1>
          <p className="muted">{t('games.note')}</p>
        </div>
        <div className="card text-center">
          <p className="muted text-sm">{t('games.balance')}</p>
          <p className="text-3xl brand">{fmtNumber(balance, i18n.language)} 🪙</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {GAMES.map((g) => (
          <button key={g} className={`btn ${game === g ? 'btn-gold' : 'btn-ghost'}`}
            onClick={() => { setGame(g); setView(''); setMsg(''); }}>
            {t(`games.${g}`)}
          </button>
        ))}
      </div>

      <div className="card space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="label !mb-0">{t('games.bet')}</span>
          {BETS.map((b) => (
            <button key={b} className={`btn ${bet === b ? 'btn-gold' : 'btn-ghost'}`}
              disabled={playing} onClick={() => setBet(b)}>{b}</button>
          ))}
        </div>

        {game === 'blackjack' ? (
          <div className="space-y-3 text-center">
            <p>{t('games.dealer')}: {dealer.length ? (playing ? `${card(dealer[0])} 🂠` : `${dealer.map(card).join(' ')} = ${handValue(dealer)}`) : '—'}</p>
            <p className="text-xl">{t('games.you')}: {player.length ? `${player.map(card).join(' ')} = ${handValue(player)}` : '—'}</p>
            {playing ? (
              <div className="flex gap-2 justify-center">
                <button className="btn btn-gold" onClick={hit}>{t('games.hit')}</button>
                <button className="btn" onClick={() => void stand()}>{t('games.stand')}</button>
              </div>
            ) : (
              <button className="btn btn-gold" disabled={busy} onClick={startBlackjack}>{t('games.deal')}</button>
            )}
          </div>
        ) : (
          <div className="space-y-3 text-center">
            {view && <p className="text-4xl py-2" dir="ltr">{view}</p>}
            {game === 'guess' && (
              <div className="flex flex-wrap gap-2 justify-center">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button key={n} className={`btn ${pick === n ? 'btn-gold' : 'btn-ghost'}`}
                    onClick={() => setPick(n)}>{n}</button>
                ))}
              </div>
            )}
            <button className="btn btn-gold" disabled={busy} onClick={() => void playSimple(game)}>
              {t('games.play')}
            </button>
          </div>
        )}
        {msg && <p className="text-center font-semibold" role="status">{msg}</p>}
        {balance < BETS[0] && (
          <div className="text-center">
            <button className="btn btn-ghost" onClick={() => save(100, history)}>{t('games.topUp')}</button>
          </div>
        )}
      </div>

      {history.length > 0 && (
        <section className="card">
          <h2 className="font-semibold mb-2">{t('games.history')}</h2>
          <ul className="space-y-1 text-sm">
            {history.map((r, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span>{t(`games.${r.game}`)}</span>
                <span className={r.payout >= r.bet ? 'ok' : 'error'}>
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
