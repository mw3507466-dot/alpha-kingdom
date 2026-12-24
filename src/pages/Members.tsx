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
import { isBranchAdmin, localRankFor, localRolesFor } from '../lib/localAdmin';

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
          'id, username, anime_nickname, title, avatar_url, guilds(name), rank_definitions(*)',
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
          .select('id, username, anime_nickname, avatar_url, guilds(name), rank_definitions(*)')
          .order('anime_nickname')
          .limit(50);
        if (clean)
          plain = plain.or(`username.ilike."%${clean}%",anime_nickname.ilike."%${clean}%"`);
        if (guildId) plain = plain.eq('guild_id', guildId);
        return unwrap<MemberRow[]>(plain).catch(() => [] as MemberRow[]);
      }
    };
    const rows = await fromDb();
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
        avatar_url: null,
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
          <Link key={m.id} to={`/members/${encodeURIComponent(m.username)}`} className="card card-link">
            <p className="font-semibold">{m.anime_nickname}</p>
            <p className="muted text-sm">@{m.username}</p>
            <p className="text-sm">
              <span className="brand">{guildDisplayName(m.guilds?.name)}</span> ·{' '}
              {pickName(m.rank_definitions, i18n.language)}
            </p>
            {m.title && (
              <p className="mt-1">
                <span className="badge title-badge">{m.title}</span>
              </p>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
