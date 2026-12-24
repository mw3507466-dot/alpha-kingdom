import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '../hooks/useQuery';
import AuthBackdrop from '../features/auth/AuthBackdrop';
import { GUILD_FLAGS, guildDisplayName } from '../lib/guilds';
import { emptyStats, fetchKingdom } from '../lib/guildData';
import { fmtNumber } from '../lib/format';

export default function Home() {
  const { t, i18n } = useTranslation();
  const kingdom = useQuery('home-kingdom', fetchKingdom);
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
            <Link to="/register" className="btn btn-gold">
              {t('nav.register')}
            </Link>
            <Link to="/login" className="btn btn-ghost">
              {t('nav.login')}
            </Link>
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
      <section>
        <h2 className="text-xl font-semibold mb-3">{t('home.guildsTitle')}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {guilds.map((g) => {
            const stats = kingdom.data?.statsBySlug.get(g.slug) ?? emptyStats();
            return (
              <Link key={g.slug} to={`/guilds/${g.slug}`} className="card card-link">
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
                <p className="mt-2 font-semibold">{t('guilds.enter')}</p>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
