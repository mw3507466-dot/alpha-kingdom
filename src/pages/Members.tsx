import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { pickName } from '../lib/format';
import { sanitizeSearch } from '../utils/text';
import type { Guild, MemberRow } from '../types/models';
import { guildDisplayName, sortGuilds } from '../lib/guilds';

export default function Members() {
  const { t, i18n } = useTranslation();
  const [term, setTerm] = useState('');
  const [guild, setGuild] = useState('');
  const guilds = useQuery('mem-guilds', () =>
    unwrap<Guild[]>(supabase.from('guilds').select('*').order('name')),
  );
  const clean = sanitizeSearch(term);
  const q = useQuery(`members:${clean}:${guild}`, async () => {
    let query = supabase
      .from('profiles')
      .select('id, username, anime_nickname, title, avatar_url, guilds(name), rank_definitions(*)')
      .order('anime_nickname')
      .limit(50);
    if (clean) query = query.or(`username.ilike."%${clean}%",anime_nickname.ilike."%${clean}%"`);
    if (guild) query = query.eq('guild_id', guild);
    try {
      return await unwrap<MemberRow[]>(query);
    } catch {
      // title column arrives with the president/admin migration
      let plain = supabase
        .from('profiles')
        .select('id, username, anime_nickname, avatar_url, guilds(name), rank_definitions(*)')
        .order('anime_nickname')
        .limit(50);
      if (clean) plain = plain.or(`username.ilike."%${clean}%",anime_nickname.ilike."%${clean}%"`);
      if (guild) plain = plain.eq('guild_id', guild);
      return unwrap<MemberRow[]>(plain);
    }
  });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('members.title')}</h1>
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
          {guilds.data &&
            sortGuilds(guilds.data).map((g) => (
              <option key={g.id} value={g.id}>
                {guildDisplayName(g.name)}
              </option>
            ))}
        </select>
      </div>
      {q.data?.length === 0 && <p className="muted">{t('common.empty')}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {q.data?.map((m) => (
          <Link key={m.id} to={`/members/${m.username}`} className="card card-link">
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
