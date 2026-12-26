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

export default function Shop() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === 'ar';
  const { session } = useAuth();
  const uid = session?.user.id ?? '';
  const [progress, setProgress] = useState<Progress>(() => loadProgress(uid || 'guest'));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const buying = useRef(false);

  useEffect(() => {
    if (uid) setProgress(loadProgress(uid));
  }, [uid]);

  const loginNeeded = t('shop.loginNeeded');

  async function buy(item: ShopItem) {
    if (buying.current) return;
    buying.current = true;
    try {
      await buyOnce(item);
    } finally {
      buying.current = false;
    }
  }

  async function buyOnce(item: ShopItem) {
    if (!session || !uid) {
      setMsg({ ok: false, text: loginNeeded });
      return;
    }
    if (progress.owned.includes(item.key)) {
      const next = { ...progress, title: ar ? item.titleAr : item.titleEn };
      setProgress(next);
      saveProgress(uid, next);
      setMsg({ ok: true, text: t('shop.equipped') });
      return;
    }
    if (progress.balance < item.price) {
      setMsg({ ok: false, text: t('games.noBalance') });
      return;
    }
    const next: Progress = {
      ...progress,
      balance: progress.balance - item.price,
      owned: [...progress.owned, item.key],
      title: ar ? item.titleAr : item.titleEn,
    };
    setProgress(next);
    saveProgress(uid, next);
    addLedger(uid, -item.price, 'shop', ar ? item.ar : item.en);
    setMsg({ ok: true, text: t('shop.bought') });
    const { error } = await supabase.rpc('buy_shop_item', {
      p_key: item.key,
      p_price: item.price,
      p_title: ar ? item.titleAr : item.titleEn,
    });
    if (uid.startsWith('local-')) return;
    if (error && !isBackendDown(error.message) && !error.message.includes('already_owned')) {
      saveProgress(uid, progress); // refused: undo the purchase on this device
      addLedger(uid, item.price, 'shop', ar ? item.ar : item.en);
      setMsg({ ok: false, text: errorText(error.message, t) });
    }
    await adoptServerBalance(uid);
    setProgress(loadProgress(uid));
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
          {session && progress.title && <p className="badge mt-1">{progress.title}</p>}
        </div>
      </div>
      {!session && (
        <p className="card">
          {loginNeeded}{' '}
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
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SHOP.map((item) => {
          const owned = Boolean(session) && progress.owned.includes(item.key);
          return (
            <article key={item.key} className="card text-center space-y-2">
              <p className="text-4xl">{item.icon}</p>
              <p className="font-semibold">{ar ? item.ar : item.en}</p>
              <p className="brand">{fmtNumber(item.price, i18n.language)} 🪙</p>
              <button
                className={`btn w-full ${owned ? 'btn-ghost' : 'btn-gold'}`}
                onClick={() => void buy(item)}
              >
                {owned ? t('shop.equip') : t('shop.buy')}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
