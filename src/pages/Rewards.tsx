import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { fmtDay, fmtNumber } from '../lib/format';
import { ACHIEVEMENTS, EVENTS, TASKS, eventWeek, periodKey, taskDestination } from '../lib/rewards';
import { loadProgress, saveProgress, type Progress } from '../lib/progress';
import { cairoDay, mondayOf } from '../lib/daily';
import { addLedger, listLedger, stampedToday } from '../lib/localContent';
import { adoptServerBalance } from '../lib/walletSync';
import { errorText } from '../lib/errors';

interface GameResult {
  bet: number;
  payout: number;
  at?: string;
}

export default function Rewards() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === 'ar';
  const { session, profile } = useAuth();
  const uid = session?.user.id ?? '';
  const [progress, setProgress] = useState<Progress>(() => loadProgress(uid || 'guest'));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const claiming = useRef(false);

  useEffect(() => {
    if (uid) setProgress(loadProgress(uid));
  }, [uid]);

  const loginNeeded = t('rewards.loginNeeded');

  // The branch task opens the member's own branch: the pending slug when
  // there is one, otherwise look the slug up from the branch id.
  const guildId = profile?.guild_id ?? '';
  const guildSlugQuery = useQuery(`rewards-guild:${guildId}`, async () => {
    if (!guildId) return '';
    const rows = await unwrap<Array<{ slug: string }>>(
      supabase.from('guilds').select('slug').eq('id', guildId).limit(1),
    ).catch(() => [] as Array<{ slug: string }>);
    return rows[0]?.slug ?? '';
  });
  const guildSlug = profile?.pending_guild_slug || guildSlugQuery.data || null;

  function update(next: Progress) {
    setProgress(next);
    saveProgress(uid, next);
  }

  const gamesPlayed = ((): GameResult[] => {
    try {
      const g = JSON.parse(localStorage.getItem(`ak-games-${uid}`) ?? 'null') as {
        history?: GameResult[];
      } | null;
      return g?.history ?? [];
    } catch {
      return [];
    }
  })();

  const today = cairoDay();
  const weekStart = mondayOf(today);
  const inWeek = (iso?: string) => Boolean(iso) && mondayOf(cairoDay(new Date(iso!))) === weekStart;
  const winsThisWeek = gamesPlayed.filter((g) => g.payout > g.bet && inWeek(g.at)).length;

  // A task pays out only when the thing it asks for really happened on
  // this device: a game today, the news opened, a transfer in the ledger.
  function taskDone(key: string): boolean {
    switch (key) {
      case 'play_game':
        return gamesPlayed.some((g) => g.at && cairoDay(new Date(g.at)) === today);
      case 'visit_branch':
        return (
          stampedToday(uid, 'visit_branch') &&
          Boolean(profile?.pending_guild_slug || profile?.guild_id)
        );
      case 'read_news':
        return stampedToday(uid, 'read_news');
      case 'win_3':
        return winsThisWeek >= 3;
      case 'transfer':
        return listLedger(uid).some((e) => e.kind === 'transfer_out' && inWeek(e.created_at));
      default:
        return false;
    }
  }

  async function claim(kind: 'task' | 'achievement', key: string, reward: number, title = '') {
    if (claiming.current) return;
    claiming.current = true;
    try {
      await claimOnce(kind, key, reward, title);
    } finally {
      claiming.current = false;
    }
  }

  async function claimOnce(kind: 'task' | 'achievement', key: string, reward: number, title = '') {
    if (!session || !uid) {
      setMsg({ ok: false, text: loginNeeded });
      return;
    }
    if (kind === 'task' && !taskDone(key)) {
      setMsg({
        ok: false,
        text: ar
          ? 'لسه ما عملتش المهمة دي، اعملها الأول وبعدين استلم 👑'
          : 'You have not done this task yet — do it first, then claim 👑',
      });
      return;
    }
    const stamp =
      kind === 'task'
        ? `${key}:${periodKey(TASKS.find((x) => x.key === key)?.period ?? 'daily')}`
        : key;
    const claimed = kind === 'task' ? progress.claimedTasks : progress.claimedAchievements;
    if (claimed.includes(stamp)) return;
    const next: Progress = {
      ...progress,
      balance: progress.balance + reward,
      claimedTasks: kind === 'task' ? [...progress.claimedTasks, stamp] : progress.claimedTasks,
      claimedAchievements:
        kind === 'achievement'
          ? [...progress.claimedAchievements, stamp]
          : progress.claimedAchievements,
      title: title || progress.title,
    };
    update(next);
    addLedger(uid, reward, 'reward', key);
    setMsg({ ok: true, text: t('rewards.claimed', { amount: reward }) });
    const { error } = await supabase.rpc('claim_reward', {
      p_kind: kind,
      p_key: stamp,
      p_amount: reward,
      p_title: title,
    });
    if (uid.startsWith('local-')) return;
    if (error && !error.message.includes('already_claimed')) {
      saveProgress(uid, progress); // refused: undo the claim on this device
      addLedger(uid, -reward, 'reward', key);
      setMsg({ ok: false, text: errorText(error.message, t) });
    }
    await adoptServerBalance(uid);
    setProgress(loadProgress(uid));
  }

  const unlocked = (key: string): boolean => {
    switch (key) {
      case 'first_game':
        return gamesPlayed.length > 0;
      case 'big_win':
        return gamesPlayed.some((g) => g.payout - g.bet >= 100);
      case 'daily_3':
        return progress.claimedTasks.length >= 3;
      case 'shopper':
        return progress.owned.length > 0;
      case 'rich':
        return progress.balance >= 1000;
      default:
        return false;
    }
  };

  const week = eventWeek();
  const weekLabel = `${t('rewards.weekly')} · ${fmtDay(`${week.from}T12:00:00`, i18n.language)} – ${fmtDay(`${week.to}T12:00:00`, i18n.language)}`;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold brand">{t('rewards.title')}</h1>
        <div className="card text-center">
          <p className="muted text-sm">{t('games.balance')}</p>
          <p className="text-3xl brand">{`${fmtNumber(progress.balance, i18n.language)} 🪙`}</p>
          {session && progress.title && <p className="badge mt-1">{progress.title}</p>}
        </div>
      </div>
      {!session && (
        <p className="card">
          {loginNeeded}{' '}
          <Link to="/login" className="underline">
            {t('nav.login')}
          </Link>
        </p>
      )}
      {msg && (
        <p className={msg.ok ? 'ok' : 'error'} role="status">
          {msg.text}
        </p>
      )}

      <section>
        <h2 className="text-xl font-semibold mb-3">{t('rewards.tasks')}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {TASKS.map((task) => {
            const stamp = `${task.key}:${periodKey(task.period)}`;
            const claimed = Boolean(session) && progress.claimedTasks.includes(stamp);
            const done = claimed;
            const ready = Boolean(session) && !claimed && taskDone(task.key);
            return (
              <article key={task.key} className="card flex items-center justify-between gap-3">
                <div>
                  <p>
                    {task.icon} {ar ? task.ar : task.en}
                    {task.key === 'win_3' && session && !done
                      ? ` (${fmtNumber(Math.min(winsThisWeek, 3), i18n.language)}/3)`
                      : ''}
                  </p>
                  <p className="muted text-sm">
                    {t(`rewards.${task.period}`)} · +{task.reward} 🪙
                  </p>
                </div>
                {claimed ? (
                  <button className="btn btn-gold" disabled>
                    {t('rewards.done')}
                  </button>
                ) : ready ? (
                  <button
                    className="btn btn-gold"
                    onClick={() => void claim('task', task.key, task.reward)}
                  >
                    {t('rewards.claim')}
                  </button>
                ) : session ? (
                  <Link className="btn btn-gold" to={taskDestination(task, guildSlug)}>
                    {t('rewards.do')}
                  </Link>
                ) : (
                  <button className="btn btn-gold" disabled title={loginNeeded}>
                    {t('nav.login')}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-3">{t('rewards.achievements')}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {ACHIEVEMENTS.map((a) => {
            const done = Boolean(session) && progress.claimedAchievements.includes(a.key);
            const open = Boolean(session) && unlocked(a.key);
            return (
              <article key={a.key} className="card flex items-center justify-between gap-3">
                <div>
                  <p>
                    {a.icon} {ar ? a.ar : a.en}
                  </p>
                  <p className="muted text-sm">
                    +{a.reward} 🪙
                    {(ar ? a.titleAr : a.titleEn) ? ` · ${ar ? a.titleAr : a.titleEn}` : ''}
                  </p>
                </div>
                <button
                  className="btn btn-gold"
                  disabled={!session || done || !open}
                  title={!session ? loginNeeded : undefined}
                  onClick={() =>
                    void claim('achievement', a.key, a.reward, (ar ? a.titleAr : a.titleEn) ?? '')
                  }
                >
                  {done
                    ? t('rewards.done')
                    : !session
                      ? t('nav.login')
                      : open
                        ? t('rewards.claim')
                        : t('rewards.locked')}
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
              <p className="muted text-sm mt-2">{weekLabel}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
