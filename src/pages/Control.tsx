import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { errorText } from '../lib/errors';
import { fmtDate, fmtNumber } from '../lib/format';

// لوحة السيطرة للمحميين الاتنين بس: كل الأعضاء والنقاط والطلبات
// والبلاغات وسجل التدقيق من مكان واحد. السيرفر هو اللي بيفرض الحماية
// في control_overview() وسياسة سجل التدقيق، مش الواجهة بس.
interface ControlMember {
  id: string;
  username: string;
  nickname: string;
  status: string;
  balance: number;
  guild: string | null;
  rank: string | null;
  protected: boolean;
}
interface ControlRequest {
  id: string;
  item_key: string;
  price: number;
  detail: string | null;
  created_at: string;
  username: string;
}
interface ControlReport {
  id: string;
  category: string;
  description: string;
  status: string;
  created_at: string;
  reporter: string | null;
  reported: string | null;
}
interface ControlAudit {
  id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
  actor: string | null;
}
interface ControlOverview {
  members: ControlMember[];
  shop_requests: ControlRequest[];
  reports: ControlReport[];
  audit: ControlAudit[];
}

export default function Control() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState('');
  const [tick, setTick] = useState(0);
  const [delta, setDelta] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<Record<string, string>>({});

  const q = useQuery(`control:${tick}`, () =>
    unwrap<ControlOverview>(supabase.rpc('control_overview')),
  );
  const data = q.data;

  async function run(key: string, action: () => PromiseLike<{ error: unknown }>) {
    if (busy) return;
    setErr('');
    setOk(false);
    setBusy(key);
    try {
      const { error } = await action();
      if (error) throw error;
      setOk(true);
      setTick((n) => n + 1);
    } catch (x) {
      setErr(errorText(x, t));
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('control.title')}</h1>
        <p className="muted">{t('control.subtitle')}</p>
      </div>
      {err && <p className="error">{err}</p>}
      {ok && <p className="muted">{t('common.saved')}</p>}
      {q.error ? (
        <div className="space-y-2">
          <p className="error">{errorText(q.error, t)}</p>
          <button className="btn btn-ghost" onClick={() => setTick((n) => n + 1)}>
            {t('common.retry')}
          </button>
        </div>
      ) : !data ? (
        <p className="muted">{t('common.loading')}</p>
      ) : (
        <>
          <section className="card space-y-3">
            <h2 className="font-bold">
              {t('control.members')} ({data.members.length})
            </h2>
            {data.members.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{m.nickname || m.username}</span>
                <span className="muted">@{m.username}</span>
                {m.protected && <span className="badge">{t('control.protected')}</span>}
                <span className="muted">
                  {m.rank ?? ''} {m.guild ?? ''} · {m.status}
                </span>
                <span>
                  {t('control.balance')}: {fmtNumber(m.balance, lang)} 🪙
                </span>
                <input
                  className="input w-28"
                  inputMode="numeric"
                  placeholder={t('control.delta')}
                  value={delta[m.id] ?? ''}
                  onChange={(e) => setDelta({ ...delta, [m.id]: e.target.value })}
                />
                <input
                  className="input w-40"
                  placeholder={t('control.reason')}
                  value={reason[m.id] ?? ''}
                  onChange={(e) => setReason({ ...reason, [m.id]: e.target.value })}
                />
                <button
                  className="btn btn-gold"
                  disabled={busy !== ''}
                  onClick={() =>
                    void run(`adjust:${m.id}`, () =>
                      supabase.rpc('admin_adjust_balance', {
                        p_user: m.id,
                        p_delta: Number(delta[m.id] ?? 0),
                        p_reason: reason[m.id] ?? '',
                      }),
                    )
                  }
                >
                  {t('control.apply')}
                </button>
              </div>
            ))}
          </section>

          <section className="card space-y-3">
            <h2 className="font-bold">
              {t('control.requests')} ({data.shop_requests.length})
            </h2>
            {data.shop_requests.length === 0 && (
              <p className="muted">{t('control.noRequests')}</p>
            )}
            {data.shop_requests.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-2">
                <span className="font-bold">@{r.username}</span>
                <span>{r.item_key}</span>
                <span className="muted">
                  {fmtNumber(r.price, lang)} 🪙 · {fmtDate(r.created_at, lang)}
                </span>
                {r.detail && <span className="muted">{r.detail}</span>}
                <button
                  className="btn btn-gold"
                  disabled={busy !== ''}
                  onClick={() =>
                    void run(`req:${r.id}`, () =>
                      supabase.rpc('handle_shop_request', { p_id: r.id, p_status: 'done' }),
                    )
                  }
                >
                  {t('control.done')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={busy !== ''}
                  onClick={() =>
                    void run(`req:${r.id}`, () =>
                      supabase.rpc('handle_shop_request', {
                        p_id: r.id,
                        p_status: 'rejected',
                      }),
                    )
                  }
                >
                  {t('control.rejectRefund')}
                </button>
              </div>
            ))}
          </section>

          <section className="card space-y-3">
            <h2 className="font-bold">
              {t('control.reports')} ({data.reports.length})
            </h2>
            {data.reports.length === 0 && <p className="muted">{t('control.noReports')}</p>}
            {data.reports.map((r) => (
              <div key={r.id} className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{r.category}</span>
                  <span className="muted">
                    {t('control.reporter')}: @{r.reporter ?? '—'} · {t('control.reported')}: @
                    {r.reported ?? '—'} · {fmtDate(r.created_at, lang)}
                  </span>
                  <button
                    className="btn btn-ghost"
                    disabled={busy !== ''}
                    onClick={() =>
                      void run(`report:${r.id}`, () =>
                        supabase.rpc('update_report', {
                          p_id: r.id,
                          p_status: 'closed',
                          p_notes: '',
                        }),
                      )
                    }
                  >
                    {t('control.closeReport')}
                  </button>
                </div>
                <p className="muted">{r.description}</p>
              </div>
            ))}
          </section>

          <section className="card space-y-3">
            <h2 className="font-bold">{t('control.audit')}</h2>
            {data.audit.length === 0 && <p className="muted">{t('control.noAudit')}</p>}
            {data.audit.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center gap-2">
                <span className="muted">{fmtDate(a.created_at, lang)}</span>
                <span className="font-bold">@{a.actor ?? '—'}</span>
                <span>{a.action}</span>
                <span className="muted">
                  {a.target_type ?? ''} {a.target_id ?? ''}
                </span>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
