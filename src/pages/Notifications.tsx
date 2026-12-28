import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { fmtDate, fmtNumber } from '../lib/format';
import {
  listLocalNotifications,
  markAllLocalRead,
  markLocalRead,
  type LocalNotification,
} from '../lib/localContent';
import type { NotificationRow } from '../types/models';
import { positionByKey } from '../lib/hierarchy';
import { notificationParams, notificationText } from '../lib/notifications';
import { SUPPORT_GROUP_URL } from '../components/SupportButton';

export default function Notifications() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { session } = useAuth();
  const uid = session?.user.id ?? '';
  const [localTick, setLocalTick] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!uid) return;
    // A report with no reply for two days earns one support note.
    void supabase.rpc('check_stale_reports').then(() => q.reload());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);
  const q = useQuery(`notifs:${uid}`, () =>
    unwrap<NotificationRow[]>(
      supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
    ).catch(() => [] as NotificationRow[]),
  );

  // Database rows win; notifications raised on this device (a published
  // announcement, a transfer that landed) show alongside them.
  void localTick;
  const seen = new Set((q.data ?? []).map((n) => n.id));
  const items: LocalNotification[] = [
    ...((q.data ?? []) as LocalNotification[]),
    ...listLocalNotifications(uid).filter((n) => !seen.has(n.id)),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));

  async function markAll() {
    if (busy) return;
    setBusy(true);
    markAllLocalRead(uid);
    setLocalTick((n) => n + 1);
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('is_read', false)
      .then(
        () => undefined,
        () => undefined,
      );
    setBusy(false);
    q.reload();
  }
  async function markOne(n: LocalNotification) {
    if (n.id.startsWith('local-notif-')) {
      markLocalRead(n.id);
      setLocalTick((x) => x + 1);
      return;
    }
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', n.id)
      .then(
        () => undefined,
        () => undefined,
      );
    q.reload();
  }
  function text(n: NotificationRow): string {
    const raw = notificationParams(n.params);
    const params = {
      ...raw,
      ...(typeof raw.amount === 'number' ? { amount: fmtNumber(raw.amount, lang) } : {}),
      ...(typeof raw.delta === 'number' ? { delta: fmtNumber(raw.delta, lang) } : {}),
      ...(typeof raw.position === 'string'
        ? {
            position:
              positionByKey(raw.position)?.[lang === 'ar' ? 'name_ar' : 'name_en'] ?? raw.position,
          }
        : {}),
      ...(typeof raw.category === 'string'
        ? { category: t(`reports.categories.${raw.category}`, { defaultValue: raw.category }) }
        : {}),
      ...(n.type === 'report_status' && typeof raw.status === 'string'
        ? { status: t(`status.${raw.status}`, { defaultValue: raw.status }) }
        : {}),
      ...(n.type === 'title_granted' && !raw.title
        ? { title: lang === 'ar' ? 'من غير لقب' : 'no title' }
        : {}),
      ...(n.type === 'rank_approved' && !raw.to_rank
        ? {
            from_rank: lang === 'ar' ? 'رتبتك القديمة' : 'your old rank',
            to_rank: lang === 'ar' ? 'رتبة جديدة' : 'a new rank',
          }
        : {}),
    };
    return notificationText(n.type, params, (key, values) =>
      i18n.exists(key) ? t(key, values) : null,
    );
  }
  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold">{t('notifications.title')}</h1>
        <button className="btn btn-ghost" disabled={busy} onClick={() => void markAll()}>
          {t('notifications.markAll')}
        </button>
      </div>
      {items.length === 0 && !q.loading && <p className="muted">{t('common.empty')}</p>}
      <ul className="space-y-2">
        {items.map((n) => (
          <li key={n.id} className={`card ${n.is_read ? 'opacity-70' : 'border-[var(--gold)]'}`}>
            <p>{text(n)}</p>
            {n.type === 'report_stale_support' && (
              <p className="mt-2">
                <a
                  className="btn btn-gold"
                  href={SUPPORT_GROUP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('support.talk')}
                </a>
              </p>
            )}
            <p className="muted text-sm">{fmtDate(n.created_at, lang)}</p>
            {!n.is_read && (
              <button className="btn btn-ghost mt-2" onClick={() => void markOne(n)}>
                {t('notifications.markRead')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
