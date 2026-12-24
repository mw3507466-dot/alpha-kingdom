import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';

interface Row { role_key: string; name_en: string; name_ar: string; level: number; username: string | null; anime_nickname: string | null }

export default function Leadership() {
  const { t, i18n } = useTranslation();
  const q = useQuery('leadership', () => unwrap<Row[]>(supabase.rpc('get_leadership')));
  const groups = new Map<string, Row[]>();
  for (const r of q.data ?? []) groups.set(r.role_key, [...(groups.get(r.role_key) ?? []), r]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('leadership.title')}</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        {[...groups.values()].map((rows) => (
          <div key={rows[0].role_key} className="card">
            <p className="brand text-lg">{i18n.language === 'ar' ? rows[0].name_ar : rows[0].name_en}</p>
            {rows[0].username === null
              ? <p className="muted">{t('leadership.vacant')}</p>
              : rows.map((r) => <p key={r.username}><Link className="underline" to={`/members/${r.username}`}>{r.anime_nickname}</Link></p>)}
          </div>
        ))}
      </div>
    </div>
  );
}
