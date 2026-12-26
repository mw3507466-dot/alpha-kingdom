import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '../hooks/useQuery';
import AuthBackdrop from '../features/auth/AuthBackdrop';
import { GUILD_FLAGS, guildDisplayName } from '../lib/guilds';
import { emptyStats, fetchKingdom } from '../lib/guildData';
import { fmtNumber } from '../lib/format';
import { Tilt } from './Hierarchy';
import { useAuth } from '../features/auth/AuthContext';
import DailyBanner from './DailyBanner';
import { validWhatsappLink } from '../lib/localAdmin';

function groupLinks(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem('ak-group-links') ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

export default function Home() {
  const { t, i18n } = useTranslation();
  const { session, loading } = useAuth();
  const kingdom = useQuery(`home-kingdom:${session?.user.id ?? 'anon'}`, fetchKingdom);
  const guilds = kingdom.data?.guilds ?? [];
  return (
    <div className="space-y-10">
      <section className="auth-shell text-center">
        <AuthBackdrop />
        <div className="auth-hero py-10">
          <h1 className="brand text-4xl md:text-5xl font-bold">Alpha Kingdom</h1>
          <p className="text-2xl mt-1" lang="ar">
            مملكة ألفا
          </p>
          <p className="text-xl mt-4">{t('home.title')}</p>
          <p className="muted max-w-xl mx-auto mt-2">{t('home.subtitle')}</p>
          <div className="mt-6 flex gap-3 justify-center flex-wrap">
            {!loading && !session && (
              <>
                <Link to="/register" className="btn btn-gold">
                  {t('nav.register')}
                </Link>
                <Link to="/login" className="btn btn-ghost">
                  {t('nav.login')}
                </Link>
              </>
            )}
            {session && (
              <Link to="/guilds" className="btn btn-gold">
                👑 {t('nav.guilds')}
              </Link>
            )}
            <Link to="/games" className="btn btn-ghost">
              🎰 {t('nav.games')}
            </Link>
            <Link to="/help" className="btn btn-ghost">
              {t('nav.help')}
            </Link>
          </div>
          <div className="auth-chips justify-center">
            <span className="auth-chip">{t('auth.chipBranches')}</span>
            <span className="auth-chip">{t('auth.chipAdmins')}</span>
            <span className="auth-chip">{t('auth.chipRanks')}</span>
            <span className="auth-chip">{t('auth.chipSalary')}</span>
          </div>
        </div>
      </section>
      {session && <DailyBanner />}
      <section className="card card-3d text-center">
        <p className="muted text-sm">{t('home.registeredMembers')}</p>
        <p className="brand text-4xl font-bold">
          👑 {fmtNumber(kingdom.data?.totalRegistered ?? 0, i18n.language)}
        </p>
        <p className="muted text-sm mt-1">
          {t('guilds.activeCount')}: {fmtNumber(kingdom.data?.totals.active ?? 0, i18n.language)} ·{' '}
          {t('guilds.adminsCount')}: {fmtNumber(kingdom.data?.totals.admins ?? 0, i18n.language)} ·{' '}
          {t('guilds.pointsCount')}: {fmtNumber(kingdom.data?.totals.points ?? 0, i18n.language)}
        </p>
      </section>
      <section className="card card-3d">
        <h2 className="brand text-xl mb-1">🏆 صدارة الجروبات</h2>
        <p className="muted text-sm mb-3">
          الجروب اللي يجمع نقاط أكتر يتصدر. العب واكسب عشان جروبك يطلع فوق.
        </p>
        {guilds.length === 0 ? (
          <p className="muted">لسه مفيش جروبات في الصدارة.</p>
        ) : (
          <ol className="space-y-2">
            {[...guilds]
              .sort(
                (a, b) =>
                  (kingdom.data?.statsBySlug.get(b.slug)?.points ?? 0) -
                  (kingdom.data?.statsBySlug.get(a.slug)?.points ?? 0),
              )
              .slice(0, 5)
              .map((g, i) => {
                const stats = kingdom.data?.statsBySlug.get(g.slug) ?? emptyStats();
                return (
                  <li key={g.slug} className="position-row">
                    <strong>{['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`}</strong>
                    <span className="brand" dir="ltr">
                      {guildDisplayName(g.name)}
                    </span>
                    <span className="muted text-sm">
                      {fmtNumber(stats.members, i18n.language)} عضو
                    </span>
                    <span className="badge">🪙 {fmtNumber(stats.points, i18n.language)}</span>
                  </li>
                );
              })}
          </ol>
        )}
        <div className="flex gap-2 flex-wrap mt-4">
          <Link to="/rewards" className="btn btn-gold">
            🎯 مهام النهاردة
          </Link>
          <Link to="/games" className="btn btn-ghost">
            🎰 العب واكسب نقاط
          </Link>
        </div>
      </section>
      <section>
        <h2 className="text-xl font-semibold mb-3">{t('home.guildsTitle')}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {guilds.map((g) => {
            const stats = kingdom.data?.statsBySlug.get(g.slug) ?? emptyStats();
            return (
              <Tilt key={g.slug}>
                <Link to={`/guilds/${g.slug}`} className="card card-link card-3d h-full">
                  <h3 className="brand text-lg" dir="ltr">
                    {GUILD_FLAGS} {guildDisplayName(g.name)}
                  </h3>
                  <p className="muted text-sm">
                    {i18n.language === 'ar' ? g.description_ar : g.description_en}
                  </p>
                  <p className="mt-2 text-sm">
                    {t('guilds.membersCount')}: {fmtNumber(stats.members, i18n.language)} ·{' '}
                    {t('guilds.activeCount')}: {fmtNumber(stats.active, i18n.language)} ·{' '}
                    {t('guilds.adminsCount')}: {fmtNumber(stats.admins, i18n.language)} ·{' '}
                    {t('guilds.pointsCount')}: {fmtNumber(stats.points, i18n.language)}
                  </p>
                  <p className="mt-2 font-semibold">
                    {session ? t('guilds.enter') : `🔒 ${t('guilds.loginToSee')}`}
                  </p>
                </Link>
              </Tilt>
            );
          })}
        </div>
      </section>
      {(() => {
        const links = groupLinks();
        const rows: [string, string][] = [
          [t('guilds.announcements'), links.announcements ?? ''],
          [t('guilds.newspaper'), links.newspaper ?? ''],
        ].filter(([, url]) => url && validWhatsappLink(url)) as [string, string][];
        if (!rows.length) return null;
        return (
          <section className="card card-3d">
            <h2 className="brand text-xl mb-3">🍀 {t('guilds.groupLinks')}</h2>
            <div className="flex gap-2 flex-wrap">
              {rows.map(([label, url]) => (
                <a
                  key={label}
                  className="btn btn-gold"
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {label}
                </a>
              ))}
            </div>
          </section>
        );
      })()}
    </div>
  );
}
