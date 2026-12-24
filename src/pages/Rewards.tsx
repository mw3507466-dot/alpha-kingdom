import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAuth } from '../features/auth/AuthContext';
import { fmtNumber } from '../lib/format';
import { ACHIEVEMENTS, EVENTS, TASKS, periodKey } from '../lib/rewards';
import { loadProgress, saveProgress, type Progress } from '../lib/progress';

export default function Rewards() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === 'ar';
  const { session } = useAuth();
  const uid = session?.user.id ?? 'guest';
  const [progress, setProgress] = useState<Progress>(() => loadProgress(uid));
  const [msg, setMsg] = useState('');

  useEffect(() => { setProgress(loadProgress(uid)); }, [uid]);

  function update(next: Progress) {
    setProgress(next);
    saveProgress(uid, next);
  }

  async function claim(kind: 'task' | 'achievement', key: string, reward: number, title = '') {
    const stamp = kind === 'task' ? `${key}:${periodKey(TASKS.find((x) => x.key === key)?.period ?? 'daily')}` : key;
    const claimed = kind === 'task' ? progress.claimedTasks : progress.claimedAchievements;
    if (claimed.includes(stamp)) return;
    const next: Progress = {
      ...progress,
      balance: progress.balance + reward,
      claimedTasks: kind === 'task' ? [...progress.claimedTasks, stamp] : progress.claimedTasks,
      claimedAchievements: kind === 'achievement'
        ? [...progress.claimedAchievements, stamp] : progress.claimedAchievements,
      title: title || progress.title,
    };
    update(next);
    setMsg(t('rewards.claimed', { amount: reward }));
    if (session) {
      await supabase.rpc('claim_reward', { p_kind: kind, p_key: stamp, p_amount: reward, p_title: title })
        .then(() => undefined, () => undefined);
    }
  }

  const gamesPlayed = (() => {
    try {
      const g = JSON.parse(localStorage.getItem(`ak-games-${uid}`) ?? 'null') as { history?: { payout: number; bet: number }[] } | null;
      return g?.history ?? [];
    } catch { return []; }
  })();
  const unlocked = (key: string): boolean => {
    switch (key) {
      case 'first_game': return gamesPlayed.length > 0;
      case 'big_win': return gamesPlayed.some((g) => g.payout - g.bet >= 100);
      case 'daily_3': return progress.claimedTasks.length >= 3;
      case 'shopper': return progress.owned.length > 0;
      case 'rich': return progress.balance >= 1000;
      default: return false;
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold brand">{t('rewards.title')}</h1>
        <div className="card text-center">
          <p className="muted text-sm">{t('games.balance')}</p>
          <p className="text-3xl brand">{fmtNumber(progress.balance, i18n.language)} 🪙</p>
          {progress.title && <p className="badge mt-1">{progress.title}</p>}
        </div>
      </div>
      {msg && <p className="ok" role="status">{msg}</p>}

      <section>
        <h2 className="text-xl font-semibold mb-3">{t('rewards.tasks')}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {TASKS.map((task) => {
            const stamp = `${task.key}:${periodKey(task.period)}`;
            const done = progress.claimedTasks.includes(stamp);
            return (
              <article key={task.key} className="card flex items-center justify-between gap-3">
                <div>
                  <p>{task.icon} {ar ? task.ar : task.en}</p>
                  <p className="muted text-sm">{t(`rewards.${task.period}`)} · +{task.reward} 🪙</p>
                </div>
                <button className="btn btn-gold" disabled={done}
                  onClick={() => void claim('task', task.key, task.reward)}>
                  {done ? t('rewards.done') : t('rewards.claim')}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-3">{t('rewards.achievements')}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {ACHIEVEMENTS.map((a) => {
            const done = progress.claimedAchievements.includes(a.key);
            const open = unlocked(a.key);
            return (
              <article key={a.key} className="card flex items-center justify-between gap-3">
                <div>
                  <p>{a.icon} {ar ? a.ar : a.en}</p>
                  <p className="muted text-sm">+{a.reward} 🪙{(ar ? a.titleAr : a.titleEn) ? ` · ${ar ? a.titleAr : a.titleEn}` : ''}</p>
                </div>
                <button className="btn btn-gold" disabled={done || !open}
                  onClick={() => void claim('achievement', a.key, a.reward, (ar ? a.titleAr : a.titleEn) ?? '')}>
                  {done ? t('rewards.done') : open ? t('rewards.claim') : t('rewards.locked')}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-3">{t('rewards.events')}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {EVENTS.map((e) => (
            <article key={e.key} className="card">
              <p className="text-2xl">{e.icon}</p>
              <p className="mt-1">{ar ? e.ar : e.en}</p>
              <p className="brand font-semibold mt-2">{t('rewards.prize', { amount: fmtNumber(e.prize, i18n.language) })}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
