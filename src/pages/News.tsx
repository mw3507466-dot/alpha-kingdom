import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { errorText } from '../lib/errors';
import { fmtDate } from '../lib/format';
import { sanitizeSearch } from '../utils/text';
import { backendDown } from '../lib/localAccounts';
import {
  listLocalNews,
  mergeNews,
  notifyLocal,
  patchLocalNews,
  publishLocalNews,
  stampToday,
  type LocalNews,
} from '../lib/localContent';
import type { Announcement } from '../types/models';
import { fetchNewspaperLink } from '../lib/links';

export default function News() {
  const { t, i18n } = useTranslation();
  const { can, profile, isAdmin, isLocal, session } = useAuth();
  const canPublish = can('announcements.publish') || isAdmin;
  const [term, setTerm] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [localTick, setLocalTick] = useState(0);
  const clean = sanitizeSearch(term);
  const q = useQuery(`news:${clean}:${canPublish}`, async () => {
    let query = supabase
      .from('announcements')
      .select('*')
      .eq('status', 'published')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50);
    if (clean) query = query.or(`title.ilike."%${clean}%",body.ilike."%${clean}%"`);
    // No database yet: the on-device announcements below are the whole list.
    return unwrap<Announcement[]>(query).catch(() => [] as Announcement[]);
  });

  // Reading the news counts for today's task.
  const uid = session?.user.id ?? '';
  useEffect(() => {
    if (uid) stampToday(uid, 'read_news');
  }, [uid]);

  // Database rows win; announcements kept on this device fill the rest, so
  // publishing, pinning and archiving all work before the database exists.
  void localTick;
  const items = mergeNews(q.data ?? [], listLocalNews(clean));

  function publishLocal() {
    publishLocalNews(title, body, profile?.username ?? '');
    notifyLocal('news_published', { title: title.trim() });
    setLocalTick((n) => n + 1);
  }

  async function publish(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setMsg(null);
    setBusy(true);
    try {
      if (isLocal) {
        publishLocal();
      } else {
        const { error } = await supabase
          .from('announcements')
          .insert({ title: title.trim(), body: body.trim(), author_id: profile?.id });
        if (error && backendDown(error)) publishLocal();
        else if (error) return setMsg({ ok: false, text: errorText(error, t) });
        else notifyLocal('news_published', { title: title.trim() });
      }
      setTitle('');
      setBody('');
      setMsg({ ok: true, text: t('news.published') });
      q.reload();
    } finally {
      setBusy(false);
    }
  }

  async function patch(item: LocalNews, values: Partial<Announcement>) {
    if (busyId) return;
    setBusyId(item.id);
    try {
      if (isLocal || item.id.startsWith('local-news-')) {
        patchLocalNews(item.id, values);
        setLocalTick((n) => n + 1);
        return;
      }
      const { error } = await supabase.from('announcements').update(values).eq('id', item.id);
      if (error) setMsg({ ok: false, text: errorText(error, t) });
      q.reload();
    } finally {
      setBusyId('');
    }
  }
  const newspaper = useQuery('newspaper-link', fetchNewspaperLink);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('news.title')}</h1>
      {newspaper.data && (
        <p>
          <a
            className="btn btn-gold"
            href={newspaper.data}
            target="_blank"
            rel="noopener noreferrer"
          >
            📰 {t('guilds.newspaper')}
          </a>
        </p>
      )}
      {canPublish && (
        <form onSubmit={publish} className="card space-y-3">
          <h2 className="font-semibold">{t('news.create')}</h2>
          <div>
            <label className="label" htmlFor="nt">
              {t('news.titleField')}
            </label>
            <input
              id="nt"
              className="input"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="nb">
              {t('news.bodyField')}
            </label>
            <textarea
              id="nb"
              className="input"
              rows={4}
              required
              maxLength={5000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
          {msg && (
            <p className={msg.ok ? 'ok' : 'error'} role="alert">
              {msg.text}
            </p>
          )}
          <button className="btn btn-gold" disabled={busy}>
            {busy ? t('common.loading') : t('news.publish')}
          </button>
        </form>
      )}
      <input
        className="input"
        placeholder={t('news.searchPlaceholder')}
        aria-label={t('common.search')}
        value={term}
        onChange={(e) => setTerm(e.target.value)}
      />
      {items.length === 0 && !q.loading && <p className="muted">{t('common.empty')}</p>}
      <div className="space-y-3">
        {items.map((a) => (
          <article key={a.id} className="card">
            <h2 className="font-semibold">
              {a.is_pinned && <span className="badge me-2">{t('news.pinned')}</span>}
              {a.title}
            </h2>
            <p className="muted text-sm">
              {fmtDate(a.created_at, i18n.language)} · {a.guild_id ? '' : t('news.kingdomWide')}
            </p>
            <p className="whitespace-pre-wrap mt-2">{a.body}</p>
            {canPublish && (
              <div className="flex gap-2 mt-3">
                <button
                  className="btn btn-ghost"
                  disabled={busyId === a.id}
                  onClick={() => void patch(a, { is_pinned: !a.is_pinned })}
                >
                  {a.is_pinned ? t('news.unpin') : t('news.pin')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={busyId === a.id}
                  onClick={() => void patch(a, { status: 'archived' })}
                >
                  {t('news.archive')}
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
