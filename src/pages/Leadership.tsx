import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { HIERARCHY } from '../lib/roles';
import { localAccounts, nameKey } from '../lib/localAccounts';
import { branchAdmins, localRolesFor } from '../lib/localAdmin';
import { OFFICIAL_GUILDS } from '../lib/guilds';

interface Row {
  role_key: string;
  name_en: string;
  name_ar: string;
  level: number;
  username: string | null;
  anime_nickname: string | null;
}

// Holders from the accounts on this device, for while the database has no
// leadership rows: the president flag, granted roles, and branch admins
// (who run their branch, so they sit in the admiral seat).
function localHolders(): Row[] {
  const rows: Row[] = [];
  const add = (roleKey: string, username: string, nickname: string) => {
    if (
      !rows.some(
        (r) => r.role_key === roleKey && nameKey(r.username ?? '') === nameKey(username),
      )
    )
      rows.push({
        role_key: roleKey,
        name_en: '',
        name_ar: '',
        level: 0,
        username,
        anime_nickname: nickname || null,
      });
  };
  for (const account of localAccounts()) {
    if (account.president) add('founder', account.username, account.nickname);
    for (const key of localRolesFor(account.username))
      add(key === 'president' ? 'founder' : key, account.username, account.nickname);
  }
  for (const guild of OFFICIAL_GUILDS)
    for (const username of branchAdmins(guild.slug)) {
      const account = localAccounts().find(
        (a) => nameKey(a.username) === nameKey(username),
      );
      add('admiral', account?.username ?? username, account?.nickname ?? '');
    }
  return rows;
}

export default function Leadership() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === 'ar';
  const q = useQuery('leadership', async () => {
    try {
      return await unwrap<Row[]>(supabase.rpc('get_leadership'));
    } catch {
      return [] as Row[];
    }
  });
  const fromDb = (q.data ?? []).some((r) => r.username);
  const rows = fromDb ? (q.data ?? []) : localHolders();
  const holders = (key: string) =>
    rows.filter(
      (r) => r.username && (r.role_key === key || (key === 'founder' && r.role_key === 'president')),
    );
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('leadership.title')}</h1>
      <p className="muted">{t('leadership.note')}</p>
      <ol className="grid gap-3 sm:grid-cols-2">
        {HIERARCHY.map((seat, i) => (
          <li key={seat.key} className="card">
            <p className="brand text-lg">
              {i + 1}. {seat.icon} {ar ? seat.name_ar : seat.name_en}
            </p>
            {holders(seat.key).length === 0 ? (
              <p className="muted">{t('leadership.vacant')}</p>
            ) : (
              holders(seat.key).map((r) => (
                <p key={`${seat.key}-${r.username}`}>
                  <Link
                    className="underline"
                    to={`/members/${encodeURIComponent(r.username ?? '')}`}
                  >
                    {r.anime_nickname || r.username}
                  </Link>
                </p>
              ))
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
