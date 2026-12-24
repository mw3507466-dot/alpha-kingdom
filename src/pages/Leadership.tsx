import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { HIERARCHY } from '../lib/roles';

interface Row { role_key: string; name_en: string; name_ar: string; level: number; username: string | null; anime_nickname: string | null }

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
  const holders = (key: string) =>
    (q.data ?? []).filter(
      (r) => r.username && (r.role_key === key || (key === 'founder' && r.role_key === 'president')),
    );
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('leadership.title')}</h1>
      <p className="muted">{t('leadership.note')}</p>
      <ol className="grid gap-3 sm:grid-cols-2">
        {HIERARCHY.map((seat, i) => (
          <li key={seat.key} className="card">
            <p className="brand text-lg">{i + 1}. {seat.icon} {ar ? seat.name_ar : seat.name_en}</p>
            {holders(seat.key).length === 0 ? (
              <p className="muted">{t('leadership.vacant')}</p>
            ) : (
              holders(seat.key).map((r) => (
                <p key={r.username}>
                  <Link className="underline" to={`/members/${r.username}`}>{r.anime_nickname || r.username}</Link>
                </p>
              ))
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
