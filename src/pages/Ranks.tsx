import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { errorText, isBackendDown } from '../lib/errors';
import { fmtDay, pickName } from '../lib/format';
import type { Rank } from '../types/models';
import {
  LOCAL_RANKS,
  addLocalRankRequest,
  localRankFor,
  localRankRequests,
} from '../lib/localAdmin';
import { nameKey } from '../lib/localAccounts';
import {
  POSITION_GROUPS,
  fetchLeadership,
  holdersByTitle,
  programmerRows,
} from '../lib/hierarchy';
import TalkButton from '../components/TalkButton';
import { Link } from 'react-router-dom';

interface Req {
  id: string;
  status: string;
  reason: string;
  review_note: string | null;
  created_at: string;
  rank_definitions: Rank | null;
}

export default function Ranks() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { profile, session } = useAuth();
  const ranks = useQuery('ranks', async () => {
    try {
      return await unwrap<Rank[]>(supabase.from('rank_definitions').select('*').order('level'));
    } catch {
      return [] as Rank[];
    }
  });
  const mine = useQuery(`my-req:${profile?.id ?? ''}`, async () => {
    if (!session) return [] as Req[];
    try {
      return await unwrap<Req[]>(
        supabase
          .from('rank_requests')
          .select('id, status, reason, review_note, created_at, rank_definitions(*)')
          .eq('user_id', session.user.id)
          .order('created_at', { ascending: false }),
      );
    } catch {
      return [] as Req[];
    }
  });
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [localTick, setLocalTick] = useState(0);
  void localTick;
  const leaders = useQuery('leadership', fetchLeadership);
  const byTitle = holdersByTitle(leaders.data ?? []);
  const programmers = programmerRows(leaders.data ?? []);
  const dbRanks = ranks.data ?? [];
  // The numbered ladder stops at admiral and sits last, under the
  // sovereignty, gorosei and royal titles.
  const shown = (dbRanks.length > 0 ? dbRanks : LOCAL_RANKS)
    .filter((r) => r.level <= 8)
    .map((r) => (r.level === 1 ? { ...r, name_ar: 'عضو', name_en: 'Member' } : r))
    .slice()
    .sort((a, b) => a.level - b.level);
  const current =
    shown.find((r) => r.id === profile?.rank_id) ??
    (profile ? localRankFor(profile.username) : null);
  const higher = shown.filter((r) => r.level > (current?.level ?? 0));
  // Requests kept on this device show next to the database ones, with the
  // founder's decision once he reviews them in the panel.
  const myLocal: Req[] = profile
    ? localRankRequests()
        .filter((r) => nameKey(r.username) === nameKey(profile.username))
        .map((r) => ({
          id: r.id,
          status: r.status,
          reason: r.reason,
          review_note: r.note || null,
          created_at: r.created_at,
          rank_definitions: LOCAL_RANKS.find((x) => x.id === r.rank) ?? null,
        }))
    : [];
  const myRequests = [...myLocal, ...(mine.data ?? [])].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  const hasPending = myRequests.some((r) => r.status === 'pending');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (hasPending) {
      setMsg({ ok: false, text: t('errors.request_pending') });
      return;
    }
    setBusy(true);
    try {
      if (target.startsWith('local-rank-')) {
        // No database yet: keep the request on this device for the founder.
        addLocalRankRequest(profile?.username ?? '', target, reason);
      } else {
        try {
          await unwrap<string>(
            supabase.rpc('request_rank', { p_rank_id: target, p_reason: reason }),
          );
        } catch (x) {
          if (!isBackendDown(x)) throw x;
          const level = shown.find((r) => r.id === target)?.level;
          const localRank = LOCAL_RANKS.find((r) => r.level === level);
          if (!localRank) throw x;
          addLocalRankRequest(profile?.username ?? '', localRank.id, reason);
        }
      }
      setMsg({ ok: true, text: t('ranks.sent') });
      setReason('');
      setTarget('');
      setLocalTick((n) => n + 1);
      mine.reload();
    } catch (x) {
      setMsg({ ok: false, text: errorText(x, t) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('ranks.title')}</h1>
      <p className="muted">{t('ranks.intro')}</p>
      {POSITION_GROUPS.map((group) => (
        <section key={group.key} className="card">
          <h2 className="brand text-xl">
            {group.icon} {lang === 'ar' ? group.name_ar : group.name_en}
          </h2>
          <ol className="grid gap-2 sm:grid-cols-2 mt-3">
            {group.positions.map((pos) => (
              <li key={pos.key} className="card">
                <p>
                  {pos.icon} {lang === 'ar' ? pos.name_ar : pos.name_en}
                </p>
                {(byTitle.get(pos.key) ?? []).map((r) => (
                  <div
                    key={`${pos.key}-${r.username}`}
                    className="flex items-center justify-between gap-2 flex-wrap mt-1"
                  >
                    <Link
                      className="underline"
                      to={`/members/${encodeURIComponent(r.username ?? '')}`}
                    >
                      {r.anime_nickname || r.username}
                    </Link>
                    <TalkButton userId={r.user_id} username={r.username} hasContact={r.has_contact} price={r.talk_price} contact={r.contact} />
                  </div>
                ))}
              </li>
            ))}
          </ol>
        </section>
      ))}
      <section className="card">
        <h2 className="brand text-xl">⚔️ {t('ranks.ladder')}</h2>
        <ol className="grid gap-2 sm:grid-cols-2 mt-3">
          {shown.map((r) => (
            <li
              key={r.id}
              className={`card ${current && r.level === current.level ? 'border-[var(--gold)]' : ''}`}
            >
              {r.level - 1}. {pickName(r, lang)}
              {current && r.level === current.level && (
                <span className="badge ms-2">{t('dashboard.rank')}</span>
              )}
            </li>
          ))}
        </ol>
      </section>
      <section className="card">
        <h2 className="brand text-xl">💻 {t('programmers.title')}</h2>
        <ol className="grid gap-2 sm:grid-cols-2 mt-3">
          {programmers.map((r) => (
            <li key={r.username} className="card">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <Link className="underline" to={`/members/${encodeURIComponent(r.username ?? '')}`}>
                  {r.anime_nickname || r.username}
                </Link>
                <TalkButton userId={r.user_id} username={r.username} hasContact={r.has_contact} price={r.talk_price} contact={r.contact} />
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="grid gap-3 sm:grid-cols-2">
        <article className="card">
          <h2 className="brand text-xl">👑 {t('ranks.founder')}</h2>
          <ul className="list-disc ps-5 mt-2 space-y-1">
            <li>{t('ranks.founderPerk1')}</li>
            <li>{t('ranks.founderPerk2')}</li>
            <li>{t('ranks.founderPerk3')}</li>
          </ul>
        </article>
        <article className="card">
          <h2 className="brand text-xl">♛ {t('ranks.emperor')}</h2>
          <ul className="list-disc ps-5 mt-2 space-y-1">
            <li>{t('ranks.emperorPerk1')}</li>
            <li>{t('ranks.emperorPerk2')}</li>
            <li>{t('ranks.emperorPerk3')}</li>
          </ul>
        </article>
      </section>
      {session && (
        <form onSubmit={submit} className="card space-y-3 max-w-lg">
          <h2 className="font-semibold">{t('ranks.requestTitle')}</h2>
          {higher.length === 0 ? (
            <p className="muted">{t('ranks.maxRank')}</p>
          ) : (
            <>
              <div>
                <label className="label" htmlFor="tr">
                  {t('ranks.target')}
                </label>
                <select
                  id="tr"
                  className="input"
                  required
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                >
                  <option value="" />
                  {higher.map((r) => (
                    <option key={r.id} value={r.id}>
                      {pickName(r, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="rs">
                  {t('ranks.reason')}
                </label>
                <textarea
                  id="rs"
                  className="input"
                  required
                  minLength={5}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              {hasPending && <p className="muted text-sm">{t('errors.request_pending')}</p>}
              {msg && (
                <p className={msg.ok ? 'ok' : 'error'} role="alert">
                  {msg.text}
                </p>
              )}
              <button className="btn btn-gold" disabled={busy || hasPending}>
                {t('ranks.send')}
              </button>
            </>
          )}
        </form>
      )}
      {session && myRequests.length > 0 && (
        <section className="card">
          <h2 className="font-semibold mb-2">{t('ranks.myRequests')}</h2>
          <ul className="space-y-2">
            {myRequests.map((r) => (
              <li key={r.id}>
                {pickName(r.rank_definitions, lang)} —{' '}
                <span className="badge">{t(`status.${r.status}`)}</span>
                <span className="muted text-sm"> {fmtDay(r.created_at, lang)}</span>
                {r.review_note && <p className="muted text-sm">{r.review_note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
