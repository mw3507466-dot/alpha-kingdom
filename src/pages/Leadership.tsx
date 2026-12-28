import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '../hooks/useQuery';
import { HIERARCHY } from '../lib/roles';
import {
  fetchLeadership,
  holdersByTitle,
  programmerRows,
  titleKeyForRole,
  type LeaderRow,
} from '../lib/hierarchy';
import TalkButton from '../components/TalkButton';

function Holder({ row }: { row: LeaderRow }) {
  return (
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <Link className="underline" to={`/members/${encodeURIComponent(row.username ?? '')}`}>
        {row.anime_nickname || row.username}
      </Link>
      <TalkButton userId={row.user_id} username={row.username} hasContact={row.has_contact} price={row.talk_price} contact={row.contact} />
    </div>
  );
}

export default function Leadership() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === 'ar';
  const q = useQuery('leadership', fetchLeadership);
  const rows = q.data ?? [];
  const byTitle = holdersByTitle(rows);
  const programmers = programmerRows(rows);
  const holders = (seatKey: string) =>
    seatKey === 'programmers' ? programmers : (byTitle.get(titleKeyForRole(seatKey)) ?? []);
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
              <div className="space-y-2 mt-1">
                {holders(seat.key).map((r) => (
                  <Holder key={`${seat.key}-${r.username}`} row={r} />
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
