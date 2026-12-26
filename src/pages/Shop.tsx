import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAuth } from '../features/auth/AuthContext';
import { fmtNumber } from '../lib/format';
import { SHOP, type ShopItem } from '../lib/rewards';
import { loadProgress, saveProgress, type Progress } from '../lib/progress';
import { addLedger } from '../lib/localContent';
import { adoptServerBalance } from '../lib/walletSync';
import { errorText, isBackendDown } from '../lib/errors';
import { localReports, setLocalReportStatus } from '../lib/localAdmin';

export default function Shop() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === 'ar';
  const { session, profile, isAdmin } = useAuth();
  const uid = session?.user.id ?? '';
  const [items, setItems] = useState<ShopItem[]>(SHOP);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<Progress>(() => loadProgress(uid || 'guest'));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [myReports, setMyReports] = useState<number | null>(null);
  const buying = useRef(false);

  useEffect(() => {
    if (uid) setProgress(loadProgress(uid));
  }, [uid]);

  useEffect(() => {
    void supabase
      .from('shop_services')
      .select('key, price')
      .then(({ data }) => {
        if (!data?.length) return;
        const prices = new Map(data.map((row) => [row.key, Number(row.price)]));
        setItems(SHOP.map((item) => ({ ...item, price: prices.get(item.key) ?? item.price })));
      });
  }, []);

  useEffect(() => {
    if (!uid || uid.startsWith('local-')) {
      setMyReports(
        localReports().filter(
          (r) => r.reported === profile?.username && r.status !== 'closed' && r.status !== 'rejected',
        ).length,
      );
      return;
    }
    void supabase.rpc('report_count', { p_user: uid }).then(({ data, error }) => {
      if (!error && typeof data === 'number') setMyReports(data);
    });
  }, [uid, profile?.username]);

  async function savePrice(item: ShopItem) {
    const price = Math.floor(Number(drafts[item.key]));
    if (!Number.isFinite(price) || price < 1 || price > 100000) return;
    const { error } = await supabase.rpc('set_shop_service_price', {
      p_key: item.key,
      p_price: price,
    });
    if (error && !uid.startsWith('local-')) {
      setMsg({ ok: false, text: errorText(error.message, t) });
      return;
    }
    setItems((rows) => rows.map((row) => (row.key === item.key ? { ...row, price } : row)));
    setMsg({ ok: true, text: t('shop.priceSaved') });
  }

  async function buy(item: ShopItem) {
    if (buying.current) return;
    buying.current = true;
    try {
      if (!session || !uid) {
        setMsg({ ok: false, text: t('shop.loginNeeded') });
        return;
      }
      if (item.key === 'warning_review' && myReports === 0) {
        setMsg({ ok: false, text: t('shop.noReports') });
        return;
      }
      if (progress.balance < item.price) {
        setMsg({ ok: false, text: t('games.noBalance') });
        return;
      }
      const before = progress;
      const next = { ...progress, balance: progress.balance - item.price };
      setProgress(next);
      saveProgress(uid, next);
      addLedger(uid, -item.price, 'shop', ar ? item.ar : item.en);
      const { error } = await supabase.rpc('buy_shop_item', {
        p_key: item.key,
        p_price: item.price,
        p_title: '',
      });
      if (!uid.startsWith('local-') && error && !isBackendDown(error.message)) {
        saveProgress(uid, before);
        addLedger(uid, item.price, 'shop', ar ? item.ar : item.en);
        setProgress(before);
        setMsg({ ok: false, text: errorText(error.message, t) });
        return;
      }
      if (item.key === 'warning_review') {
        const open = localReports()
          .filter(
            (r) =>
              r.reported === profile?.username && r.status !== 'closed' && r.status !== 'rejected',
          )
          .at(-1);
        if (open && (uid.startsWith('local-') || error)) {
          try { setLocalReportStatus(open.id, 'closed', profile?.username ?? ''); } catch { /* خلاص */ }
        }
        setMyReports((n) => (n === null ? n : Math.max(0, n - 1)));
      }
      setMsg({ ok: true, text: t('shop.bought') });
      await adoptServerBalance(uid);
      setProgress(loadProgress(uid));
    } finally {
      buying.current = false;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold brand">{t('shop.title')}</h1>
          <p className="muted">{t('shop.note')}</p>
        </div>
        <div className="card text-center">
          <p className="muted text-sm">{t('games.balance')}</p>
          <p className="text-3xl brand">
            {session ? `${fmtNumber(progress.balance, i18n.language)} 🪙` : '—'}
          </p>
        </div>
      </div>
      {!session && (
        <p className="card">
          {t('shop.loginNeeded')}{' '}
          <Link to="/login" className="underline">
            {t('nav.login')}
          </Link>
        </p>
      )}
      {msg && (
        <p className={msg.ok ? 'ok' : 'error'} role="status">
          {msg.text}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <article key={item.key} className="card text-center space-y-2">
            <p className="text-4xl">{item.icon}</p>
            <p className="font-semibold">{ar ? item.ar : item.en}</p>
            <p className="brand">{fmtNumber(item.price, i18n.language)} 🪙</p>
            {item.key === 'warning_review' && myReports !== null && (
              <p className="muted text-sm">
                {myReports > 0 ? t('shop.reportsOnYou', { count: myReports }) : t('shop.noReports')}
              </p>
            )}
            {isAdmin && (
              <div className="flex gap-2">
                <input
                  className="input"
                  type="number"
                  min="1"
                  max="100000"
                  value={drafts[item.key] ?? item.price}
                  onChange={(e) => setDrafts((d) => ({ ...d, [item.key]: e.target.value }))}
                  aria-label={ar ? item.ar : item.en}
                />
                <button className="btn btn-ghost shrink-0" onClick={() => void savePrice(item)}>
                  {t('shop.savePrice')}
                </button>
              </div>
            )}
            <button className="btn btn-gold w-full" onClick={() => void buy(item)}>
              {t('shop.buy')}
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
