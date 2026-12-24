import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { fmtDate, fmtNumber } from '../lib/format';
import type { NotificationRow } from '../types/models';

export default function Notifications() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const q = useQuery('notifs', () => unwrap<NotificationRow[]>(supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100)));
  async function markAll() {
    await supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
    q.reload();
  }
  async function markOne(id: string) {
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    q.reload();
  }
  function text(n: NotificationRow): string {
    const params = { ...n.params, ...(typeof n.params.amount === 'number' ? { amount: fmtNumber(n.params.amount, lang) } : {}),
      ...(typeof n.params.delta === 'number' ? { delta: fmtNumber(n.params.delta, lang) } : {}) };
    const key = `notifications.types.${n.type}`;
    return i18n.exists(key) ? t(key, params) : t('notifications.types.unknown');
  }
  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold">{t('notifications.title')}</h1>
        <button className="btn btn-ghost" onClick={() => void markAll()}>{t('notifications.markAll')}</button>
      </div>
      {q.data?.length === 0 && <p className="muted">{t('common.empty')}</p>}
      <ul className="space-y-2">
        {q.data?.map((n) => (
          <li key={n.id} className={`card ${n.is_read ? 'opacity-70' : 'border-[var(--gold)]'}`}>
            <p>{text(n)}</p>
            <p className="muted text-sm">{fmtDate(n.created_at, lang)}</p>
            {!n.is_read && <button className="btn btn-ghost mt-2" onClick={() => void markOne(n.id)}>{t('notifications.markRead')}</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
