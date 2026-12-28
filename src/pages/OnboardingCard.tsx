import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { loadProgress, saveProgress } from '../lib/progress';
import { errorText } from '../lib/errors';

interface Status {
  profile: boolean;
  game: boolean;
  daily: boolean;
  claimed: string[];
}

export default function OnboardingCard() {
  const { i18n, t } = useTranslation();
  const ar = i18n.language === 'ar';
  const { profile, isLocal } = useAuth();
  const uid = profile?.id ?? '';
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const q = useQuery(`onboarding:${uid}`, async (): Promise<Status> => {
    if (!isLocal) {
      // No on-device fallback for server members: local claimed state
      // could hide the card before the server ever paid the steps.
      return unwrap<Status>(supabase.rpc('onboarding_status'));
    }
    const claimed = JSON.parse(localStorage.getItem(`ak-onboarding:${uid}`) ?? '[]') as string[];
    const answers = JSON.parse(localStorage.getItem(`ak-daily-answers:${uid}`) ?? '{}') as object;
    return {
      profile: Boolean((profile as { avatar_url?: string } | null)?.avatar_url && profile?.bio),
      game: ((JSON.parse(localStorage.getItem(`ak-games-${uid}`) ?? '{}') as { history?: unknown[] }).history?.length ?? 0) > 0,
      daily: Object.keys(answers).length > 0,
      claimed,
    };
  });

  const d = q.data;
  if (!d || d.claimed.length >= 3) return null;
  const steps = [
    { key: 'profile', done: d.profile, to: '/settings', label: ar ? 'حط صورتك ونبذة عنك' : 'Add your photo and bio' },
    { key: 'game', done: d.game, to: '/games', label: ar ? 'العب أول لعبة' : 'Play your first game' },
    { key: 'daily', done: d.daily, to: '/dashboard', label: ar ? 'جاوب سؤال اليوم' : "Answer today's question" },
  ];
  const doneCount = steps.filter((s) => d.claimed.includes(s.key)).length;

  async function claim(step: string) {
    if (busy) return;
    setBusy(true);
    setMsg('');
    if (isLocal) {
      const key = `ak-onboarding:${uid}`;
      const claimed = JSON.parse(localStorage.getItem(key) ?? '[]') as string[];
      if (!claimed.includes(step)) {
        claimed.push(step);
        localStorage.setItem(key, JSON.stringify(claimed));
        const progress = loadProgress(uid);
        saveProgress(uid, { ...progress, balance: progress.balance + 100 });
        window.dispatchEvent(new Event('ak-balance-changed'));
      }
      q.reload();
      setBusy(false);
      return;
    }
    const { error } = await supabase.rpc('claim_onboarding_step', { p_step: step });
    if (error) setMsg(errorText(error.message, t));
    else window.dispatchEvent(new Event('ak-balance-changed'));
    q.reload();
    setBusy(false);
  }

  return (
    <section className="card space-y-3">
      <h2 className="font-semibold text-lg">
        🌱 {ar ? `ابدأ رحلتك في المملكة ${doneCount} من 3` : `Start your kingdom journey ${doneCount}/3`}
      </h2>
      {steps.map((step) => {
        const claimed = d.claimed.includes(step.key);
        return (
          <div key={step.key} className="flex flex-wrap items-center justify-between gap-2">
            <p>
              {claimed ? '✅' : step.done ? '🎁' : '⬜'} {step.label}{' '}
              <span className="muted text-sm">(+100 🪙)</span>
            </p>
            {claimed ? null : step.done ? (
              <button className="btn btn-gold" disabled={busy} onClick={() => void claim(step.key)}>
                {ar ? 'استلم 100' : 'Claim 100'}
              </button>
            ) : (
              <Link className="btn btn-ghost" to={step.to}>
                {ar ? 'روح' : 'Go'}
              </Link>
            )}
          </div>
        );
      })}
      {msg && <p className="muted">{msg}</p>}
    </section>
  );
}
