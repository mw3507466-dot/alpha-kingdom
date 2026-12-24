import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { findUserId } from '../lib/members';
import { errorText } from '../lib/errors';

const CATEGORIES = ['harassment', 'spam', 'cheating', 'rules', 'other'];

export default function Reports() {
  const { t } = useTranslation();
  const [user, setUser] = useState('');
  const [category, setCategory] = useState('rules');
  const [description, setDescription] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      let reported: string | null = null;
      if (user.trim()) {
        reported = await findUserId(user);
        if (!reported) return setMsg({ ok: false, text: t('reports.userNotFound') });
      }
      await unwrap<null>(supabase.rpc('submit_report', { p_reported: reported, p_category: category, p_description: description }));
      setMsg({ ok: true, text: t('reports.sent') });
      setUser('');
      setDescription('');
    } catch (x) {
      setMsg({ ok: false, text: errorText(x, t) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="card max-w-lg space-y-4">
      <h1 className="text-2xl font-semibold">{t('reports.title')}</h1>
      <p className="muted">{t('reports.intro')}</p>
      <div><label className="label" htmlFor="ru">{t('reports.reported')}</label>
        <input id="ru" className="input" value={user} onChange={(e) => setUser(e.target.value)} /></div>
      <div><label className="label" htmlFor="rc">{t('reports.category')}</label>
        <select id="rc" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{t(`reports.categories.${c}`)}</option>)}
        </select></div>
      <div><label className="label" htmlFor="rd">{t('reports.description')}</label>
        <textarea id="rd" className="input" rows={5} required minLength={10} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="alert">{msg.text}</p>}
      <button className="btn btn-gold" disabled={busy}>{t('reports.submit')}</button>
    </form>
  );
}
