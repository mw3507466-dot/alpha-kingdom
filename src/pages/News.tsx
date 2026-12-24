import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { errorText } from '../lib/errors';
import { fmtDate } from '../lib/format';
import { sanitizeSearch } from '../utils/text';
import type { Announcement } from '../types/models';

export default function News() {
  const { t, i18n } = useTranslation();
  const { can, profile, isAdmin } = useAuth();
  const canPublish = can('announcements.publish') || isAdmin;
  const [term, setTerm] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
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
    return unwrap<Announcement[]>(query);
  });

  async function publish(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const { error } = await supabase
      .from('announcements')
      .insert({ title: title.trim(), body: body.trim(), author_id: profile?.id });
    if (error) return setMsg({ ok: false, text: errorText(error, t) });
    setTitle('');
    setBody('');
    setMsg({ ok: true, text: t('news.published') });
    q.reload();
  }
  async function patch(id: string, values: Partial<Announcement>) {
    const { error } = await supabase.from('announcements').update(values).eq('id', id);
    if (error) setMsg({ ok: false, text: errorText(error, t) });
    q.reload();
  }
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('news.title')}</h1>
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
          <button className="btn btn-gold">{t('news.publish')}</button>
        </form>
      )}
      <input
        className="input"
        placeholder={t('news.searchPlaceholder')}
        aria-label={t('common.search')}
        value={term}
        onChange={(e) => setTerm(e.target.value)}
      />
      {q.data?.length === 0 && <p className="muted">{t('common.empty')}</p>}
      <div className="space-y-3">
        {q.data?.map((a) => (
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
                  onClick={() => void patch(a.id, { is_pinned: !a.is_pinned })}
                >
                  {a.is_pinned ? t('news.unpin') : t('news.pin')}
                </button>
                <button
                  className="btn btn-ghost"
                  onClick={() => void patch(a.id, { status: 'archived' })}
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
