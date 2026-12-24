import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { errorText } from '../lib/errors';
import { fmtDate, fmtNumber } from '../lib/format';
import type { TxRow } from '../types/models';
import { loadProgress } from '../lib/progress';
import { backendDown, localAccounts, nameKey } from '../lib/localAccounts';
import { listLedger, parseAmount, transferLocal } from '../lib/localContent';

// Re-exported so other pages can put a line in a member's wallet history
// without reaching into the content store themselves.
export { addLedger } from '../lib/localContent';

interface HistoryLine {
  id: string;
  label: string;
  amount: number; // signed
  created_at: string;
}

export default function Wallet() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { profile, isLocal } = useAuth();
  const uid = profile?.id ?? '';
  const [localTick, setLocalTick] = useState(0);
  const q = useQuery(`wallet:${uid}:${isLocal}`, async () => {
    if (isLocal) return { balance: loadProgress(uid).balance, tx: [] as TxRow[] };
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
    return { balance: wallet.balance, tx };
  });
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [key, setKey] = useState(() => crypto.randomUUID()); // one key per attempt: retries can never double-send
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Members registered on this device, offered as recipient suggestions.
  const recipients = localAccounts().filter(
    (a) => a.id !== uid && nameKey(a.username) !== nameKey(profile?.username ?? ''),
  );

  function sendLocal(n: number) {
    transferLocal(uid, profile?.username ?? '', to.trim(), n);
    setLocalTick((x) => x + 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setMsg(null);
    const n = parseAmount(amount);
    if (!Number.isSafeInteger(n) || n <= 0)
      return setMsg({ ok: false, text: t('errors.invalid_amount') });
    setBusy(true);
    try {
      if (isLocal) {
        sendLocal(n);
      } else {
        try {
          await unwrap<string>(
            supabase.rpc('transfer_funds', {
              p_recipient_username: to.trim(),
              p_amount: n,
              p_idempotency_key: key,
            }),
          );
        } catch (x) {
          // No database yet: move the points between the accounts on this
          // device instead of refusing the transfer outright.
          if (!backendDown(x)) throw x;
          sendLocal(n);
        }
      }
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

  // One history: database transactions plus the on-device ledger lines
  // (local transfers, rewards, shop buys) newest first.
  void localTick;
  const history: HistoryLine[] = [
    ...(q.data?.tx ?? []).map((x) => ({
      id: x.id,
      label: describe(x),
      amount: x.to_user === uid ? x.amount : -x.amount,
      created_at: x.created_at,
    })),
    ...listLedger(uid).map((e) => ({
      id: e.id,
      label:
        e.kind === 'transfer_out'
          ? t('wallet.sentTo', { name: e.other ?? '' })
          : e.kind === 'transfer_in'
            ? t('wallet.receivedFrom', { name: e.other ?? '' })
            : e.kind === 'salary'
              ? t('wallet.salary')
              : e.kind === 'game' || e.kind === 'daily'
                ? t('wallet.game')
                : e.kind === 'adjustment'
                  ? t('wallet.adjustment')
                  : t('wallet.reward'),
      amount: e.amount,
      created_at: e.created_at,
    })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const balance = isLocal ? loadProgress(uid).balance : q.data?.balance;

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-semibold">{t('wallet.title')}</h1>
      <div className="card">
        <p className="muted text-sm">{t('dashboard.balance')}</p>
        <p className="text-3xl brand">{balance !== undefined ? fmtNumber(balance, lang) : '…'}</p>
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
            list="wallet-recipients"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
          <datalist id="wallet-recipients">
            {recipients.map((a) => (
              <option key={a.id} value={a.username} />
            ))}
          </datalist>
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
          {busy ? t('common.loading') : t('wallet.send')}
        </button>
      </form>
      <section className="card">
        <h2 className="font-semibold mb-2">{t('wallet.history')}</h2>
        {history.length === 0 && !q.loading && <p className="muted">{t('common.empty')}</p>}
        <ul className="divide-y divide-[var(--border)]">
          {history.map((x) => (
            <li key={x.id} className="py-2 flex justify-between gap-3">
              <span>
                {x.label}
                <span className="muted text-sm block">{fmtDate(x.created_at, lang)}</span>
              </span>
              <span dir="ltr" className={x.amount >= 0 ? 'ok' : 'error'}>
                {x.amount >= 0 ? '+' : '−'}
                {fmtNumber(Math.abs(x.amount), lang)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
