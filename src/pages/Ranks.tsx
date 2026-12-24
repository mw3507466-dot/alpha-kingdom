import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { errorText } from '../lib/errors';
import { fmtDay, pickName } from '../lib/format';
import type { Rank } from '../types/models';
import { LOCAL_RANKS, localRankFor } from '../lib/localAdmin';

interface Req { id: string; status: string; reason: string; review_note: string | null; created_at: string; rank_definitions: Rank | null }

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
      return await unwrap<Req[]>(supabase.from('rank_requests').select('id, status, reason, review_note, created_at, rank_definitions(*)').eq('user_id', session.user.id).order('created_at', { ascending: false }));
    } catch {
      return [] as Req[];
    }
  });
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dbRanks = ranks.data ?? [];
  const shown = (dbRanks.length > 0 ? dbRanks : LOCAL_RANKS).slice().sort((a, b) => a.level - b.level);
  const current =
    shown.find((r) => r.id === profile?.rank_id) ??
    (profile ? localRankFor(profile.username) : null);
  const higher = shown.filter((r) => r.level > (current?.level ?? 0));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      if (target.startsWith('local-rank-')) {
        // No database yet: keep the request on this device for the president.
        const key = 'ak-rank-requests';
        const list = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown[];
        list.push({ username: profile?.username ?? '', rank: target, reason, at: new Date().toISOString() });
        localStorage.setItem(key, JSON.stringify(list));
      } else {
        await unwrap<string>(supabase.rpc('request_rank', { p_rank_id: target, p_reason: reason }));
      }
      setMsg({ ok: true, text: t('ranks.sent') });
      setReason('');
      mine.reload();
    } catch (x) {
      setMsg({ ok: false, text: errorText(x, t) });
    }
  }
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('ranks.title')}</h1>
      <p className="muted">{t('ranks.intro')}</p>
      <ol className="grid gap-2 sm:grid-cols-2">
        {shown.map((r) => (
          <li key={r.id} className={`card ${r.id === profile?.rank_id ? 'border-[var(--gold)]' : ''}`}>{r.level}. {pickName(r, lang)}</li>
        ))}
      </ol>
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
          {higher.length === 0 ? <p className="muted">{t('ranks.maxRank')}</p> : (
            <>
              <div><label className="label" htmlFor="tr">{t('ranks.target')}</label>
                <select id="tr" className="input" required value={target} onChange={(e) => setTarget(e.target.value)}>
                  <option value="" />
                  {higher.map((r) => <option key={r.id} value={r.id}>{pickName(r, lang)}</option>)}
                </select></div>
              <div><label className="label" htmlFor="rs">{t('ranks.reason')}</label>
                <textarea id="rs" className="input" required minLength={5} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
              {msg && <p className={msg.ok ? 'ok' : 'error'} role="alert">{msg.text}</p>}
              <button className="btn btn-gold">{t('ranks.send')}</button>
            </>
          )}
        </form>
      )}
      {session && (mine.data?.length ?? 0) > 0 && (
        <section className="card">
          <h2 className="font-semibold mb-2">{t('ranks.myRequests')}</h2>
          <ul className="space-y-2">
            {mine.data?.map((r) => (
              <li key={r.id}>{pickName(r.rank_definitions, lang)} — <span className="badge">{t(`status.${r.status}`)}</span>
                <span className="muted text-sm"> {fmtDay(r.created_at, lang)}</span>
                {r.review_note && <p className="muted text-sm">{r.review_note}</p>}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
