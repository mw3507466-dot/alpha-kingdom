import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';

// Beside your own name: put your number/username and your price, or
// leave the price empty to make talking to you free.
export default function TalkEditor({
  contact,
  price,
}: {
  contact?: string | null;
  price?: number | null;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(contact ?? '');
  const [amount, setAmount] = useState(price ? String(price) : '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function save() {
    const parsed = amount.trim() === '' ? 0 : Math.floor(Number(amount));
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1000000) {
      setMsg(t('talk.badPrice'));
      return;
    }
    setBusy(true);
    setMsg('');
    const { error } = await supabase.rpc('set_my_talk', {
      p_contact: value.trim(),
      p_price: parsed,
    });
    setBusy(false);
    setMsg(error ? t('talk.failed') : t('talk.saved'));
    if (!error) setOpen(false);
  }

  if (!open)
    return (
      <span className="inline-flex flex-col items-start gap-1">
        <button type="button" className="btn btn-ghost" onClick={() => { setOpen(true); if (!value) void supabase.rpc('my_contact').then(({data}) => { if (typeof data === 'string' && data) setValue(data); }); }}>
          ✏️ {t('talk.editMine')}
        </button>
        {msg && <span className="muted text-sm">{msg}</span>}
      </span>
    );
  return (
    <span className="flex flex-col gap-2 w-full max-w-xs">
      <input
        className="input"
        placeholder={t('talk.myContact')}
        aria-label={t('talk.myContact')}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <input
        className="input"
        inputMode="numeric"
        placeholder={t('talk.myPrice')}
        aria-label={t('talk.myPrice')}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      <span className="flex gap-2">
        <button type="button" className="btn btn-gold" disabled={busy} onClick={() => void save()}>
          {t('common.save')}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
          {t('common.cancel')}
        </button>
      </span>
      {msg && <span className="muted text-sm">{msg}</span>}
    </span>
  );
}
