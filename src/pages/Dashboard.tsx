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
import DailyBanner from './DailyBanner';

export default function Dashboard() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { profile, isPresident, isAdmin } = useAuth();
  const uid = profile?.id ?? '';
  const info = useQuery(`dash:${uid}`, async () => {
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
      unwrap<{ balance: number }>(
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
  const d = info.data;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">
        {t('dashboard.welcome', { name: profile?.anime_nickname ?? '' })}
        {isPresident && <span className="badge ms-2">👑 {t('dashboard.president')}</span>}
        {!isPresident && isAdmin && <span className="badge ms-2">{t('dashboard.admin')}</span>}
      </h1>
      <DailyBanner />
      {info.loading && <p className="muted">{t('common.loading')}</p>}
      {d && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card">
              <p className="muted text-sm">{t('dashboard.guild')}</p>
              <p className="brand text-xl" dir="ltr">
                {GUILD_FLAGS}{' '}
                {guildDisplayName(d.guild?.name ?? officialGuildName(profile?.pending_guild_slug))}
              </p>
            </div>
            <div className="card">
              <p className="muted text-sm">{t('dashboard.rank')}</p>
              <p className="text-xl">{pickName(d.rank, lang)}</p>
            </div>
            <div className="card">
              <p className="muted text-sm">{t('dashboard.balance')}</p>
              <p className="text-xl">{fmtNumber(d.wallet.balance, lang)}</p>
            </div>
            <div className="card">
              <p className="muted text-sm">{t('dashboard.totalMembers')}</p>
              <p className="text-xl">{fmtNumber(d.memberCount, lang)}</p>
            </div>
            {!!profile?.title && (
              <div className="card">
                <p className="muted text-sm">{t('dashboard.titleLabel')}</p>
                <p className="text-xl">{profile.title}</p>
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
            {d.news.length === 0 && <p className="muted">{t('common.empty')}</p>}
            <ul className="space-y-3">
              {d.news.map((a) => (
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
