import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '../hooks/useQuery';
import { fetchLeadership, programmerRows } from '../lib/hierarchy';
import TalkButton from '../components/TalkButton';

// Programmers live in the top menu, not as a section. Only the two
// protected programmers are here; support cards do not belong on this
// page. Each one shows his own username or number only if he put it in
// his account settings.
export default function Programmers() {
  const { t } = useTranslation();
  const q = useQuery('leadership', fetchLeadership);
  const rows = programmerRows(q.data ?? []);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('programmers.title')}</h1>
      <p className="muted">{t('programmers.note')}</p>
      {rows.length === 0 ? (
        <p className="muted">{q.loading ? t('common.loading') : t('programmers.empty')}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {rows.map((r) => (
            <div key={r.username} className="card space-y-2">
              <p className="brand text-lg">💻 {t('programmers.title')}</p>
              <p className="text-lg">
                <Link className="underline" to={`/members/${encodeURIComponent(r.username ?? '')}`}>
                  {r.anime_nickname || r.username}
                </Link>{' '}
                <span className="muted" dir="ltr">
                  @{r.username}
                </span>
              </p>
              {r.contact ? (
                <p dir="ltr" className="select-all">
                  {r.contact}
                </p>
              ) : null}
              <TalkButton userId={r.user_id} username={r.username} hasContact={r.has_contact} price={r.talk_price} contact={r.contact} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
