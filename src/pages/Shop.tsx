import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAuth } from '../features/auth/AuthContext';
import { fmtNumber } from '../lib/format';
import { SHOP, type ShopItem } from '../lib/rewards';
import { loadProgress, saveProgress, type Progress } from '../lib/progress';

export default function Shop() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === 'ar';
  const { session } = useAuth();
  const uid = session?.user.id ?? 'guest';
  const [progress, setProgress] = useState<Progress>(() => loadProgress(uid));
  const [msg, setMsg] = useState('');

  useEffect(() => { setProgress(loadProgress(uid)); }, [uid]);

  async function buy(item: ShopItem) {
    if (progress.owned.includes(item.key)) {
      const next = { ...progress, title: ar ? item.titleAr : item.titleEn };
      setProgress(next); saveProgress(uid, next);
      setMsg(t('shop.equipped'));
      return;
    }
    if (progress.balance < item.price) { setMsg(t('games.noBalance')); return; }
    const next: Progress = {
      ...progress,
      balance: progress.balance - item.price,
      owned: [...progress.owned, item.key],
      title: ar ? item.titleAr : item.titleEn,
    };
    setProgress(next); saveProgress(uid, next);
    setMsg(t('shop.bought'));
    if (session) {
      await supabase.rpc('buy_shop_item', {
        p_key: item.key, p_price: item.price, p_title: ar ? item.titleAr : item.titleEn,
      }).then(() => undefined, () => undefined);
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
          <p className="text-3xl brand">{fmtNumber(progress.balance, i18n.language)} 🪙</p>
          {progress.title && <p className="badge mt-1">{progress.title}</p>}
        </div>
      </div>
      {msg && <p className="ok" role="status">{msg}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SHOP.map((item) => {
          const owned = progress.owned.includes(item.key);
          return (
            <article key={item.key} className="card text-center space-y-2">
              <p className="text-4xl">{item.icon}</p>
              <p className="font-semibold">{ar ? item.ar : item.en}</p>
              <p className="brand">{fmtNumber(item.price, i18n.language)} 🪙</p>
              <button className={`btn w-full ${owned ? 'btn-ghost' : 'btn-gold'}`}
                onClick={() => void buy(item)}>
                {owned ? t('shop.equip') : t('shop.buy')}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
