import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { fmtNumber, pickName } from '../lib/format';
import type { Guild, MemberRow } from '../types/models';
import { useAuth } from '../features/auth/AuthContext';
import { GUILD_FLAGS, guildDisplayName, officialGuildCards, sortGuilds } from '../lib/guilds';

export function GuildDirectory() {
  const { t, i18n } = useTranslation();
  const { session } = useAuth();
  const q = useQuery(`guild-dir:${session?.user.id ?? 'anon'}`, async () => {
    const guilds = await unwrap<Guild[]>(
      supabase.from('guilds').select('*').eq('is_archived', false).order('name'),
    );
    const stats = session
      ? await unwrap<{ guild_id: string; member_count: number }[]>(
          supabase.from('guild_stats').select('*'),
        )
      : [];
    return { guilds, counts: new Map(stats.map((s) => [s.guild_id, s.member_count])) };
  });
  const list = q.data?.guilds.length ? sortGuilds(q.data.guilds) : officialGuildCards();
  return (
    <div>
      <h1 className="text-2xl font-semibold mb-1">{t('guilds.title')}</h1>
      <p className="muted mb-4">{t('guilds.branchNote')}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((g) => {
          const body = (
            <>
              <h2 className="brand text-xl" dir="ltr">
                {GUILD_FLAGS} {guildDisplayName(g.name)}
              </h2>
              <p className="muted text-sm">
                {i18n.language === 'ar' ? g.description_ar : g.description_en}
              </p>
              {session && (
                <p className="mt-2">
                  {t('guilds.members', { count: q.data?.counts.get(g.id) ?? 0 })}
                </p>
              )}
            </>
          );
          return session && !g.id.startsWith('official-') ? (
            <Link key={g.id} to={`/guilds/${g.slug}`} className="card card-link">
              {body}
            </Link>
          ) : (
            <div key={g.id} className="card">
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function GuildPage() {
  const { slug = '' } = useParams();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const q = useQuery(`guild:${slug}`, async () => {
    const g = await unwrap<Guild>(supabase.from('guilds').select('*').eq('slug', slug).single());
    const members = await unwrap<MemberRow[]>(
      supabase
        .from('profiles')
        .select('id, username, anime_nickname, avatar_url, guilds(name), rank_definitions(*)')
        .eq('guild_id', g.id)
        .order('anime_nickname')
        .limit(200),
    );
    const leaders = await unwrap<
      { profiles: { username: string; anime_nickname: string } | null }[]
    >(
      supabase
        .from('guild_leaders')
        .select('profiles(username, anime_nickname)')
        .eq('guild_id', g.id)
        .eq('is_active', true),
    );
    return { g, members, admins: leaders.map((l) => l.profiles).filter(Boolean) };
  });
  if (q.loading) return <p className="muted">{t('common.loading')}</p>;
  if (!q.data) return <p className="error">{t('errors.generic')}</p>;
  const { g, members, admins } = q.data;
  return (
    <div className="space-y-4">
      <h1 className="brand text-3xl" dir="ltr">
        {GUILD_FLAGS} {guildDisplayName(g.name)}
      </h1>
      <p className="muted">{lang === 'ar' ? g.description_ar : g.description_en}</p>
      <div className="card">
        <p className="muted text-sm">{t('guilds.admins')}</p>
        {admins.length === 0 ? (
          <p>{t('guilds.noAdmins')}</p>
        ) : (
          <p className="flex gap-2 flex-wrap mt-1">
            {admins.map(
              (a) =>
                a && (
                  <Link key={a.username} className="badge" to={`/members/${a.username}`}>
                    {a.anime_nickname}
                  </Link>
                ),
            )}
          </p>
        )}
        <p className="muted text-sm mt-2">{t('guilds.branchNote')}</p>
      </div>
      <section className="card">
        <h2 className="font-semibold mb-2">
          {t('guilds.memberList')} ({fmtNumber(members.length, lang)})
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {members.map((m) => (
            <li key={m.id}>
              <Link className="underline" to={`/members/${m.username}`}>
                {m.anime_nickname}
              </Link>
              <span className="muted text-sm"> — {pickName(m.rank_definitions, lang)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
