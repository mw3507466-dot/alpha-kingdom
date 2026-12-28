import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '../hooks/useQuery';
import { fmtNumber, pickName } from '../lib/format';
import { useAuth } from '../features/auth/AuthContext';
import { GUILD_FLAGS, guildDisplayName } from '../lib/guilds';
import { emptyStats, fetchKingdom, type GuildMember, type GuildStats } from '../lib/guildData';
import { HierarchySection, Tilt } from './Hierarchy';
import { validWhatsappLink } from '../lib/localAdmin';
import { stampToday } from '../lib/localContent';

function StatsRow({ stats }: { stats: GuildStats }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const items: [string, number][] = [
    [t('guilds.membersCount'), stats.members],
    [t('guilds.activeCount'), stats.active],
    [t('guilds.adminsCount'), stats.admins],
    [t('guilds.pointsCount'), stats.points],
  ];
  return (
    <div className="grid grid-cols-4 gap-2 mt-3 text-center">
      {items.map(([label, value]) => (
        <div key={label}>
          <p className="brand text-lg leading-none">{fmtNumber(value, lang)}</p>
          <p className="muted text-xs mt-1">{label}</p>
        </div>
      ))}
      {stats.place > 0 && (
        <p className="col-span-4 muted text-sm">{t('guilds.place', { place: stats.place })}</p>
      )}
    </div>
  );
}

export function GuildDirectory() {
  const { t, i18n } = useTranslation();
  const { session } = useAuth();
  const q = useQuery(`guild-dir:${session?.user.id ?? 'anon'}`, fetchKingdom);
  const guilds = q.data?.guilds ?? [];
  return (
    <div>
      <h1 className="text-2xl font-semibold mb-1">{t('guilds.title')}</h1>
      <p className="muted mb-4">{session ? t('guilds.branchNote') : t('guilds.previewNote')}</p>
      {q.data && (
        <section className="card mb-4">
          <h2 className="font-semibold">{t('guilds.totalsTitle')}</h2>
          <StatsRow stats={q.data.totals} />
        </section>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {guilds.map((g) => (
          <Tilt key={g.slug}>
            <Link to={`/guilds/${g.slug}`} className="card card-link card-3d h-full">
              <h2 className="brand text-xl" dir="ltr">
                {GUILD_FLAGS} {guildDisplayName(g.name)}
              </h2>
              <p className="muted text-sm">
                {i18n.language === 'ar' ? g.description_ar : g.description_en}
              </p>
              <StatsRow stats={q.data?.statsBySlug.get(g.slug) ?? emptyStats()} />
              <p className="mt-3 font-semibold">
                {session ? t('guilds.enter') : t('guilds.previewEnter')}
              </p>
            </Link>
          </Tilt>
        ))}
      </div>
    </div>
  );
}

function MemberCard({ m }: { m: GuildMember }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const name = m.anime_nickname || m.username;
  return (
    <li className="card flex items-center gap-3">
      {m.avatar_url ? (
        <img src={m.avatar_url} alt="" className="w-11 h-11 rounded-full object-cover" />
      ) : (
        <span className="brand w-11 h-11 rounded-full grid place-items-center text-lg shrink-0">
          {name.trim().charAt(0) || '؟'}
        </span>
      )}
      <div className="min-w-0">
        <Link className="underline font-semibold" to={`/members/${encodeURIComponent(m.username)}`}>
          {name}
        </Link>
        <p className="muted text-sm">
          {[m.title, pickName(m.rank_definitions, lang)].filter(Boolean).join(' — ')}
          {m.points > 0 && ` · ${fmtNumber(m.points, lang)} ${t('guilds.pointsCount')}`}
        </p>
        <p className="flex gap-1 flex-wrap mt-1">
          {m.isPresident && <span className="badge">{t('guilds.presidentBadge')}</span>}
          {!m.isPresident && m.isAdmin && <span className="badge">{t('guilds.adminBadge')}</span>}
          {m.isOnline && <span className="badge">🟢 {t('guilds.activeNow')}</span>}
        </p>
        {!m.isOnline && m.last_seen && (
          <p className="muted text-xs mt-1">
            {t('guilds.lastSeen', {
              when: new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(new Date(m.last_seen)),
            })}
          </p>
        )}
      </div>
    </li>
  );
}

export function GuildPage() {
  const { slug = '' } = useParams();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { session, profile } = useAuth();
  const [search, setSearch] = useState('');
  // Opening your own branch page is what completes the visit task.
  const ownSlug = profile?.pending_guild_slug ?? null;
  useEffect(() => {
    if (profile?.id && ownSlug === slug) stampToday(profile.id, 'visit_branch');
  }, [profile?.id, ownSlug, slug]);
  const q = useQuery(`guild:${slug}:${session?.user.id ?? 'anon'}`, fetchKingdom);
  if (q.loading) return <p className="muted">{t('common.loading')}</p>;
  const g = q.data?.guilds.find((x) => x.slug === slug);
  if (!g) return <p className="error">{t('errors.generic')}</p>;
  const members = q.data?.membersBySlug.get(slug) ?? [];
  const stats = q.data?.statsBySlug.get(slug) ?? emptyStats();
  const needle = search.trim().toLowerCase();
  const shown = needle
    ? members.filter(
        (m) =>
          m.username.toLowerCase().includes(needle) ||
          m.anime_nickname.toLowerCase().includes(needle) ||
          m.title.toLowerCase().includes(needle),
      )
    : members;
  return (
    <div className="space-y-4">
      <h1 className="brand text-3xl" dir="ltr">
        {GUILD_FLAGS} {guildDisplayName(g.name)}
      </h1>
      <p className="muted">{lang === 'ar' ? g.description_ar : g.description_en}</p>
      {session &&
        (() => {
          let link = (g as { whatsapp_url?: string | null }).whatsapp_url ?? '';
          if (!link) {
            try {
              link =
                (
                  JSON.parse(localStorage.getItem('ak-whatsapp-links') ?? '{}') as Record<
                    string,
                    string
                  >
                )[slug] ?? '';
            } catch {
              link = '';
            }
          }
          return link && validWhatsappLink(link) ? (
            <p className="mt-2">
              <a className="btn btn-gold" href={link} target="_blank" rel="noopener noreferrer">
                {t('guilds.joinWhatsapp')}
              </a>
            </p>
          ) : null;
        })()}
      <section className="card">
        <StatsRow stats={stats} />
        <p className="muted text-sm mt-2">{t('guilds.branchNote')}</p>
      </section>
      <HierarchySection slug={slug} />
      {!session ? (
        <section className="card text-center space-y-3">
          <p>{t('guilds.joinToParticipate')}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link to="/login" state={{ from: `/guilds/${slug}` }} className="btn btn-ghost">
              {t('nav.login')}
            </Link>
            <Link to="/register" state={{ from: `/guilds/${slug}` }} className="btn btn-gold">
              {t('nav.register')}
            </Link>
          </div>
        </section>
      ) : (
        <section>
          <h2 className="font-semibold mb-2">
            {t('guilds.memberList')} ({fmtNumber(members.length, lang)})
          </h2>
          {members.length > 0 && (
            <input
              className="input mb-3 w-full"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('guilds.searchMembers')}
            />
          )}
          {members.length === 0 ? (
            <div className="card text-center py-8">
              <p>{t('guilds.emptyMembers')}</p>
              {!session && (
                <Link to="/register" className="btn btn-gold mt-3 inline-block">
                  {t('nav.register')}
                </Link>
              )}
            </div>
          ) : shown.length === 0 ? (
            <p className="muted">{t('guilds.noResults')}</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {shown.map((m) => (
                <MemberCard key={m.id} m={m} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
