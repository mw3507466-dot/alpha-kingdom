import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../features/auth/AuthContext';
import { supabase } from '../lib/supabase';
import { adoptServerBalance } from '../lib/walletSync';
import { fmtNumber } from '../lib/format';
import {
  STREAK_REWARDS,
  cairoDay,
  claimDailyReward,
  dayDiff,
  daysToHalving,
  loadDaily,
  runWeeklyHalving,
  streakReward,
  type DailyState,
} from '../lib/daily';

// Daily streak claim, shield count and the weekly halving countdown.
// The halving runs on the first visit of the week and says so plainly.
export default function DailyBanner({ onClaim }: { onClaim?: (reward: number) => void } = {}) {
  const { t, i18n } = useTranslation();
  const { session } = useAuth();
  const uid = session?.user.id ?? '';
  const [state, setState] = useState<DailyState | null>(null);
  const [notice, setNotice] = useState('');
  const [halved, setHalved] = useState('');

  useEffect(() => {
    if (!uid) return;
    const run = runWeeklyHalving(uid);
    void Promise.resolve(supabase.rpc('apply_halving'))
      .then(() => adoptServerBalance(uid))
      .then((balance) => {
        if (balance !== null) window.dispatchEvent(new CustomEvent('ak-balance-changed'));
      })
      .catch(() => undefined);
    setState(loadDaily(uid));
    if (run.changed)
      setHalved(
        t('daily.halved', {
          before: fmtNumber(run.before, i18n.language),
          after: fmtNumber(run.after, i18n.language),
        }),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  if (!uid || !state) return null;
  const today = cairoDay();
  const claimedToday = state.lastClaim === today;
  const gap = state.lastClaim ? dayDiff(state.lastClaim, today) : null;
  const keepsStreak = gap === 1 || (gap === 2 && state.shields > 0);
  const cycleDay = claimedToday
    ? ((state.streak - 1) % 7) + 1
    : keepsStreak
      ? (state.streak % 7) + 1
      : 1;
  const nextReward = streakReward(keepsStreak ? state.streak + 1 : 1);
  const wait = daysToHalving(state, today);

  function claim() {
    const result = claimDailyReward(uid);
    setState(loadDaily(uid));
    // The reward amount is always in the notice; shield news rides along.
    const parts = [t('daily.got', { amount: fmtNumber(result.reward, i18n.language) })];
    if (result.shieldUsed) parts.push(t('daily.shieldUsed'));
    else if (result.restarted) parts.push(t('daily.restarted'));
    if (result.shieldEarned) parts.push(t('daily.shieldEarned'));
    setNotice(parts.join(' · '));
    if (!result.alreadyClaimed) {
      onClaim?.(result.reward);
      window.dispatchEvent(new CustomEvent('ak-balance-changed', { detail: result.reward }));
      void Promise.resolve(supabase.rpc('claim_daily'))
        .then(() => adoptServerBalance(uid))
        .then((balance) => {
          if (balance !== null) window.dispatchEvent(new CustomEvent('ak-balance-changed'));
        })
        .catch(() => undefined);
    }
  }

  return (
    <section className="card daily-banner">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">{t('daily.title')}</h2>
          <p className="muted text-sm">
            {t('daily.streakDays', { count: state.streak })} · 🛡️{' '}
            {t('daily.shields', { count: state.shields })}
          </p>
        </div>
        {claimedToday ? (
          <p className="ok font-semibold">{t('daily.claimed')}</p>
        ) : (
          <button className="btn btn-gold" onClick={claim}>
            {t('daily.claim', { amount: fmtNumber(nextReward, i18n.language) })}
          </button>
        )}
      </div>
      <div className="streak-track" dir="ltr">
        {STREAK_REWARDS.map((reward, i) => (
          <span
            key={i}
            className={`streak-day${i + 1 < cycleDay || (claimedToday && i + 1 === cycleDay) ? ' done' : ''}${!claimedToday && i + 1 === cycleDay ? ' next' : ''}`}
          >
            <small>{t('daily.day', { count: i + 1 })}</small>
            <strong>
              {fmtNumber(reward, i18n.language)} <span className="streak-coin">🪙</span>
            </strong>
          </span>
        ))}
      </div>
      {notice && (
        <p className="ok font-semibold mt-2" role="status">
          {notice}
        </p>
      )}
      <div className="halving-line">
        <p className="font-semibold">{t('daily.halvingTitle')}</p>
        <p className="muted text-sm">{t('daily.halvingNote')}</p>
        <p className="text-sm">
          {wait === 0 ? t('daily.halvingToday') : t('daily.halvingIn', { count: wait })}
        </p>
        {halved && (
          <p className="font-semibold mt-1" role="status">
            {halved}
          </p>
        )}
      </div>
    </section>
  );
}
