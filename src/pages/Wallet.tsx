import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { errorText } from '../lib/errors';
import { fmtDate, fmtNumber } from '../lib/format';
import type { TxRow } from '../types/models';
import { loadProgress } from '../lib/progress';

export default function Wallet() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { profile } = useAuth();
  const uid = profile?.id ?? '';
  const q = useQuery(`wallet:${uid}`, async () => {
    const wallet = await unwrap<{ balance: number }>(
      supabase.from('wallets').select('balance').eq('user_id', uid).single(),
    ).catch(() => ({ balance: loadProgress(uid).balance }));
    const tx = await unwrap<TxRow[]>(
      supabase
        .from('transactions')
        .select(
          'id, amount, kind, created_at, from_user, to_user, from:profiles!transactions_from_user_fkey(username), to:profiles!transactions_to_user_fkey(username)',
        )
        .order('created_at', { ascending: false })
        .limit(50),
    ).catch(() => [] as TxRow[]);
    return { wallet, tx };
  });
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [key, setKey] = useState(() => crypto.randomUUID()); // one key per attempt: retries can never double-send
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const n = Number(amount);
    if (!Number.isSafeInteger(n) || n <= 0)
      return setMsg({ ok: false, text: t('errors.invalid_amount') });
    setBusy(true);
    try {
      await unwrap<string>(
        supabase.rpc('transfer_funds', {
          p_recipient_username: to.trim(),
          p_amount: n,
          p_idempotency_key: key,
        }),
      );
      setMsg({ ok: true, text: t('wallet.success') });
      setTo('');
      setAmount('');
      setKey(crypto.randomUUID());
      q.reload();
    } catch (x) {
      setMsg({ ok: false, text: errorText(x, t) });
    } finally {
      setBusy(false);
    }
  }
  function describe(x: TxRow): string {
    if (x.kind === 'salary') return t('wallet.salary');
    if (x.kind === 'game') return t('wallet.game');
    if (x.kind === 'reward') return t('wallet.reward');
    if (x.kind === 'adjustment') return t('wallet.adjustment');
    return x.from_user === uid
      ? t('wallet.sentTo', { name: x.to?.username ?? '' })
      : t('wallet.receivedFrom', { name: x.from?.username ?? '' });
  }
  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-semibold">{t('wallet.title')}</h1>
      <div className="card">
        <p className="muted text-sm">{t('dashboard.balance')}</p>
        <p className="text-3xl brand">{q.data ? fmtNumber(q.data.wallet.balance, lang) : '…'}</p>
        <p className="muted text-sm">{t('wallet.virtualNote')}</p>
      </div>
      <form onSubmit={submit} className="card space-y-3">
        <h2 className="font-semibold">{t('wallet.transfer')}</h2>
        <div>
          <label className="label" htmlFor="wr">
            {t('wallet.recipient')}
          </label>
          <input
            id="wr"
            className="input"
            required
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="wa">
            {t('wallet.amount')}
          </label>
          <input
            id="wa"
            className="input"
            required
            inputMode="numeric"
            pattern="[0-9]+"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        {msg && (
          <p className={msg.ok ? 'ok' : 'error'} role="alert">
            {msg.text}
          </p>
        )}
        <button className="btn btn-gold" disabled={busy}>
          {t('wallet.send')}
        </button>
      </form>
      <section className="card">
        <h2 className="font-semibold mb-2">{t('wallet.history')}</h2>
        {q.data?.tx.length === 0 && <p className="muted">{t('common.empty')}</p>}
        <ul className="divide-y divide-[var(--border)]">
          {q.data?.tx.map((x) => (
            <li key={x.id} className="py-2 flex justify-between gap-3">
              <span>
                {describe(x)}
                <span className="muted text-sm block">{fmtDate(x.created_at, lang)}</span>
              </span>
              <span dir="ltr" className={x.to_user === uid ? 'ok' : 'error'}>
                {x.to_user === uid ? '+' : '−'}
                {fmtNumber(x.amount, lang)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
