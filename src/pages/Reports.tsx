import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { findUserId } from '../lib/members';
import { errorText, isBackendDown } from '../lib/errors';
import { useAuth } from '../features/auth/AuthContext';
import { addLocalReport, findLocalMember } from '../lib/localAdmin';
import SupportButton from '../components/SupportButton';

const CATEGORIES = ['harassment', 'spam', 'cheating', 'rules', 'other'];

export default function Reports() {
  const { t } = useTranslation();
  const { profile, isAdmin } = useAuth();
  const [params] = useSearchParams();
  const [user, setUser] = useState(params.get('user') ?? '');
  const [category, setCategory] = useState('rules');
  const [description, setDescription] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    const reportedName = user.trim();
    try {
      let reported: string | null = null;
      if (reportedName) {
        try {
          reported = await findUserId(reportedName);
        } catch (x) {
          if (!isBackendDown(x)) throw x;
          // No database yet: the name is kept as written, but it still has
          // to belong to a member registered on this device.
          if (!findLocalMember(reportedName))
            return setMsg({ ok: false, text: t('reports.userNotFound') });
          addLocalReport({
            reporter: profile?.username ?? '',
            reported: reportedName,
            category,
            description,
          });
          setMsg({ ok: true, text: t('reports.sent') });
          setUser('');
          setDescription('');
          return;
        }
        if (!reported) {
          // A member who only exists on this device is still reportable.
          if (!findLocalMember(reportedName))
            return setMsg({ ok: false, text: t('reports.userNotFound') });
          addLocalReport({
            reporter: profile?.username ?? '',
            reported: reportedName,
            category,
            description,
          });
          setMsg({ ok: true, text: t('reports.sent') });
          setUser('');
          setDescription('');
          return;
        }
      }
      try {
        await unwrap<null>(
          supabase.rpc('submit_report', {
            p_reported: reported,
            p_category: category,
            p_description: description,
          }),
        );
      } catch (x) {
        if (!isBackendDown(x)) throw x;
        addLocalReport({
          reporter: profile?.username ?? '',
          reported: reportedName,
          category,
          description,
        });
      }
      setMsg({ ok: true, text: t('reports.sent') });
      setUser('');
      setDescription('');
    } catch (x) {
      setMsg({ ok: false, text: errorText(x, t) });
    } finally {
      setBusy(false);
    }
  }
  if (!isAdmin)
    return (
      <div className="card max-w-lg space-y-4">
        <p className="muted">{t('reports.adminOnly')}</p>
        <SupportButton />
      </div>
    );
  return (
    <form onSubmit={submit} className="card max-w-lg space-y-4">
      <h1 className="text-2xl font-semibold">{t('reports.title')}</h1>
      <p className="muted">{t('reports.intro')}</p>
      <div>
        <label className="label" htmlFor="ru">
          {t('reports.reported')}
        </label>
        <input
          id="ru"
          className="input"
          maxLength={60}
          required
          value={user}
          onChange={(e) => setUser(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="rc">
          {t('reports.category')}
        </label>
        <select
          id="rc"
          className="input"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`reports.categories.${c}`)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="rd">
          {t('reports.description')}
        </label>
        <textarea
          id="rd"
          className="input"
          rows={5}
          required
          minLength={10}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      {msg && (
        <p className={msg.ok ? 'ok' : 'error'} role="alert">
          {msg.text}
        </p>
      )}
      <button className="btn btn-gold" disabled={busy}>
        {t('reports.submit')}
      </button>
      <div className="pt-2">
        <SupportButton />
      </div>
    </form>
  );
}
