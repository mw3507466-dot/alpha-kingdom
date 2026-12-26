import CopyName from '../components/CopyName';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { pickName } from '../lib/format';
import { sanitizeSearch } from '../utils/text';
import type { Guild, MemberRow } from '../types/models';
import { guildDisplayName, guildOptions, officialGuildName } from '../lib/guilds';
import { localAccounts, nameKey } from '../lib/localAccounts';
import { isBranchAdmin, localRankFor, localReports, localRolesFor } from '../lib/localAdmin';
import { loadProgress } from '../lib/progress';

export default function Members() {
  const { t, i18n } = useTranslation();
  const [term, setTerm] = useState('');
  const [guild, setGuild] = useState('');
  const guilds = useQuery('mem-guilds', () =>
    unwrap<Guild[]>(supabase.from('guilds').select('*').order('name')),
  );
  const clean = sanitizeSearch(term);
  const q = useQuery(`members:${clean}:${guild}`, async () => {
    const chosen = guildOptions(guilds.data).find((g) => g.slug === guild);
    const guildId = chosen && !chosen.id.startsWith('official-') ? chosen.id : '';
    const fromDb = async (): Promise<MemberRow[]> => {
      let query = supabase
        .from('profiles')
        .select(
          'id, username, anime_nickname, title, avatar_url, last_seen, guilds(name), rank_definitions(*)',
        )
        .order('anime_nickname')
        .limit(50);
      if (clean) query = query.or(`username.ilike."%${clean}%",anime_nickname.ilike."%${clean}%"`);
      if (guildId) query = query.eq('guild_id', guildId);
      try {
        return await unwrap<MemberRow[]>(query);
      } catch {
        // title column arrives with the president/admin migration
        let plain = supabase
          .from('profiles')
          .select(
            'id, username, anime_nickname, avatar_url, last_seen, guilds(name), rank_definitions(*)',
          )
          .order('anime_nickname')
          .limit(50);
        if (clean)
          plain = plain.or(`username.ilike."%${clean}%",anime_nickname.ilike."%${clean}%"`);
        if (guildId) plain = plain.eq('guild_id', guildId);
        return unwrap<MemberRow[]>(plain).catch(() => [] as MemberRow[]);
      }
    };
    const rows = await fromDb();
    const counts = await unwrap<Array<{ user_id: string; total: number }>>(
      supabase.rpc('report_counts'),
    ).catch(() => [] as Array<{ user_id: string; total: number }>);
    const byId = new Map(counts.map((c) => [c.user_id, Number(c.total)]));
    const localCount = (name: string) =>
      localReports().filter(
        (r) => r.reported === name && r.status !== 'closed' && r.status !== 'rejected',
      ).length;
    for (const r of rows) r.reports = byId.get(r.id) ?? localCount(r.username);
    // Members registered on this device show here too, once each.
    const seen = new Set(rows.map((r) => nameKey(r.username)));
    const needle = clean.toLowerCase();
    for (const a of localAccounts()) {
      if (seen.has(nameKey(a.username))) continue;
      if (guild && a.guildSlug !== guild) continue;
      if (
        needle &&
        !a.username.toLowerCase().includes(needle) &&
        !(a.nickname || '').toLowerCase().includes(needle)
      )
        continue;
      rows.push({
        id: a.id,
        username: a.username,
        anime_nickname: a.nickname || a.username,
        title: a.president
          ? '👑'
          : isBranchAdmin(a.username, a.guildSlug) || localRolesFor(a.username).length > 0
            ? '🛡️'
            : '',
        avatar_url: (a as { avatar?: string }).avatar ?? null,
        points: loadProgress(a.id).balance,
        reports: localCount(a.username),
        guilds: a.guildSlug ? { name: officialGuildName(a.guildSlug) } : null,
        rank_definitions: localRankFor(a.username),
      });
    }
    return rows;
  });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">
        {t('members.title')}
        {q.data ? ` (${q.data.length})` : ''}
      </h1>
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          className="input"
          placeholder={t('members.searchPlaceholder')}
          aria-label={t('common.search')}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        <select
          className="input"
          value={guild}
          aria-label={t('auth.guild')}
          onChange={(e) => setGuild(e.target.value)}
        >
          <option value="">{t('members.allGuilds')}</option>
          {guildOptions(guilds.data).map((g) => (
            <option key={g.slug} value={g.slug}>
              {guildDisplayName(g.name)}
            </option>
          ))}
        </select>
      </div>
      {q.data?.length === 0 && <p className="muted">{t('common.empty')}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {q.data?.map((m) => (
          <Link
            key={m.id}
            to={`/members/${encodeURIComponent(m.username)}`}
            className="card card-link member-card"
          >
            <div className="flex items-center gap-3">
              {m.avatar_url ? (
                <img src={m.avatar_url} alt="" className="member-avatar" />
              ) : (
                <span className="member-avatar member-initial" aria-hidden="true">
                  {(m.anime_nickname || m.username).trim().charAt(0) || '؟'}
                </span>
              )}
              <div className="min-w-0">
                <p className="font-semibold truncate">
                  <CopyName text={m.anime_nickname}>{m.anime_nickname}</CopyName> {m.title}
                </p>
                <p className="muted text-sm truncate">
                  <CopyName text={m.username}>@{m.username}</CopyName>
                </p>
              </div>
            </div>
            <div className="member-stats">
              <span className="badge">🏰 {guildDisplayName(m.guilds?.name) || '—'}</span>
              <span className="badge">
                🎖️ {pickName(m.rank_definitions, i18n.language) || '—'}
                {m.rank_definitions ? ` · ${m.rank_definitions.level}` : ''}
              </span>
              {m.last_seen && Date.now() - new Date(m.last_seen).getTime() < 120000 && (
                <span className="badge">🟢 فاتح دلوقتي</span>
              )}
              <span className="badge">🚩 {t('profile.reportsCount')}: {m.reports ?? 0}</span>
              {typeof m.points === 'number' && (
                <span className="badge">🪙 {m.points.toLocaleString('ar-EG')}</span>
              )}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
