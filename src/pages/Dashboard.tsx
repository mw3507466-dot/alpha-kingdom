import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../features/auth/AuthContext';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { fmtDay, fmtNumber, pickName } from '../lib/format';
import type { Announcement, Rank } from '../types/models';
import { GUILD_FLAGS, guildDisplayName, officialGuildName } from '../lib/guilds';
import { fetchKingdom } from '../lib/guildData';
import { loadProgress } from '../lib/progress';
import { localRankFor } from '../lib/localAdmin';
import { listLocalNews, mergeNews, stampToday } from '../lib/localContent';
import DailyBanner from './DailyBanner';
import DailyQuestion from './DailyQuestion';
import OnboardingCard from './OnboardingCard';

export default function Dashboard() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { profile, isPresident, isAdmin, isLocal, roleName } = useAuth();
  const uid = profile?.id ?? '';
  // Bumped after a daily claim so balance, rank and title re-read at once.
  const [tick, setTick] = useState(0);
  const info = useQuery(`dash:${uid}:${tick}`, async () => {
    // Every piece falls back on its own, so a database that is not set up
    // yet never blanks the whole dashboard or the member count.
    const [rank, guild, wallet, news, kingdom] = await Promise.all([
      profile?.rank_id
        ? unwrap<Rank>(
            supabase.from('rank_definitions').select('*').eq('id', profile.rank_id).single(),
          ).catch(() => null)
        : null,
      profile?.guild_id
        ? unwrap<{ name: string }>(
            supabase.from('guilds').select('name').eq('id', profile.guild_id).single(),
          ).catch(() => null)
        : null,
      isLocal
        ? { balance: loadProgress(uid).balance }
        : unwrap<{ balance: number }>(
            supabase.from('wallets').select('balance').eq('user_id', uid).single(),
          ).catch(() => ({ balance: loadProgress(uid).balance })),
      unwrap<Announcement[]>(
        supabase
          .from('announcements')
          .select('*')
          .eq('status', 'published')
          .order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(6),
      ).catch(() => [] as Announcement[]),
      fetchKingdom().catch(() => null),
    ]);
    return { rank, guild, wallet, news, memberCount: kingdom?.totalRegistered ?? 0 };
  });

  // Opening the dashboard with a branch chosen counts as visiting it.
  const guildSlug = profile?.pending_guild_slug ?? null;
  useEffect(() => {
    if (uid && (guildSlug || profile?.guild_id)) stampToday(uid, 'visit_branch');
  }, [uid, guildSlug, profile?.guild_id]);

  // A claim anywhere (the banner below, the games page) refreshes the cards.
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    window.addEventListener('ak-balance-changed', bump);
    return () => window.removeEventListener('ak-balance-changed', bump);
  }, []);

  const d = info.data;
  const guildName = guildDisplayName(
    d?.guild?.name ?? officialGuildName(profile?.pending_guild_slug),
  );
  const rankName =
    pickName(d?.rank, lang) ||
    pickName(profile ? localRankFor(profile.username) : null, lang) ||
    roleName;
  const shopTitle = uid ? loadProgress(uid).title : '';
  const title = profile?.title || shopTitle;
  const latest = mergeNews(d?.news ?? [], listLocalNews()).slice(0, 6);
  void tick;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">
        {t('dashboard.welcome', { name: profile?.anime_nickname ?? '' })}
        {isPresident && <span className="badge ms-2">👑 {t('dashboard.president')}</span>}
        {!isPresident && isAdmin && <span className="badge ms-2">{t('dashboard.admin')}</span>}
      </h1>
      <DailyBanner onClaim={() => setTick((n) => n + 1)} />
      <OnboardingCard />
      <DailyQuestion />
      {info.loading && !d && <p className="muted">{t('common.loading')}</p>}
      {d && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card">
              <p className="muted text-sm">{t('dashboard.guild')}</p>
              {guildName ? (
                <p className="brand text-xl" dir="ltr">
                  {GUILD_FLAGS} {guildName}
                </p>
              ) : (
                <p className="text-xl">{t('auth.chooseGuild')}</p>
              )}
            </div>
            <div className="card">
              <p className="muted text-sm">{t('dashboard.rank')}</p>
              <p className="text-xl">{rankName || t('leadership.vacant')}</p>
            </div>
            <div className="card">
              <p className="muted text-sm">{t('dashboard.balance')}</p>
              <p className="text-xl">{fmtNumber(d.wallet.balance, lang)}</p>
            </div>
            <div className="card">
              <p className="muted text-sm">{t('dashboard.totalMembers')}</p>
              <p className="text-xl">{fmtNumber(d.memberCount, lang)}</p>
            </div>
            {!!title && (
              <div className="card">
                <p className="muted text-sm">{t('dashboard.titleLabel')}</p>
                <p className="text-xl">{title}</p>
              </div>
            )}
            {!!profile?.salary && (
              <div className="card">
                <p className="muted text-sm">{t('dashboard.salary')}</p>
                <p className="text-xl">{fmtNumber(profile.salary, lang)}</p>
              </div>
            )}
          </div>
          <section className="card">
            <h2 className="font-semibold mb-2">{t('dashboard.latest')}</h2>
            {latest.length === 0 && <p className="muted">{t('common.empty')}</p>}
            <ul className="space-y-3">
              {latest.map((a) => (
                <li key={a.id}>
                  <p className="font-semibold">
                    {a.is_pinned && <span className="badge me-2">{t('news.pinned')}</span>}
                    {a.title}
                  </p>
                  <p className="muted text-sm">{fmtDay(a.created_at, lang)}</p>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      <div className="flex gap-3 flex-wrap">
        <Link to="/support" className="btn btn-ghost">
          {t('nav.support')}
        </Link>
        <Link to="/help" className="btn btn-ghost">
          {t('nav.help')}
        </Link>
      </div>
    </div>
  );
}
