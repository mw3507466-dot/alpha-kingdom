import { useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

// Hidden card game: five taps on the logo, then a secret code.
export function useSecretCard() {
  const taps = useRef(0);
  const timer = useRef<number>();
  const [open, setOpen] = useState(false);
  const tap = () => {
    taps.current += 1;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => (taps.current = 0), 2000);
    if (taps.current >= 5) {
      taps.current = 0;
      setOpen(true);
    }
  };
  return { open, setOpen, tap };
}

export function SecretCard({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState('');
  const [bet, setBet] = useState('100');
  const [msg, setMsg] = useState('');
  const [card, setCard] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [needCode, setNeedCode] = useState(false);

  async function play(color: string) {
    const amount = Number(bet) || 0;
    if (amount < 10 || amount > 800) { setMsg('الرهان من 10 ل800'); return; }
    setCard(null);
    const { data, error } = await supabase.rpc('secret_card_play', {
      p_code: code,
      p_color: color,
      p_bet: amount,
    });
    if (error) {
      setMsg(error.message.includes('insufficient') ? 'رصيدك مش مكفي الرهان' : error.message.includes('daily_cap') ? 'وصلت لحد مكسب النهاردة' : 'مش قادر ألعب دلوقتي');
      return;
    }
    if (data?.wrong_code) { setMsg('الرقم غلط'); return; }
    if (data?.need_code) {
      setNeedCode(true);
      setMsg('حط الرقم السري أول مرة');
      return;
    }
    setCard(data.card);
    setHistory(data.history ?? []);
    setMsg(
      data.win
        ? `كسبت ${data.pay} 🪙 · رصيدك ${data.balance}`
        : `خسرت · رصيدك ${data.balance}`,
    );
  }

  async function saveCode() {
    const { error } = await supabase.rpc('secret_card_set_code', { p_code: code });
    setMsg(error ? 'مش قادر أحفظ الرقم' : 'اتحفظ الرقم، العب دلوقتي');
    if (!error) setNeedCode(false);
  }

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4">
      <div className="card w-full max-w-sm text-center">
        <div
          className="mx-auto mb-3 grid h-36 w-24 place-items-center rounded-xl text-4xl transition-transform duration-500"
          style={{
            background: card === 'red' ? '#b91c1c' : card === 'blue' ? '#1d4ed8' : 'var(--surface-2)',
            transform: card ? 'rotateY(360deg)' : 'none',
          }}
        >
          {card ? '🃏' : '؟'}
        </div>
        <input className="input mb-2 w-full" type="password" placeholder="الرقم السري"
          value={code} onChange={(e) => setCode(e.target.value)} />
        <input className="input mb-3 w-full" type="number" placeholder="الرهان (10 ل800)" min={10} max={800}
          value={bet} onChange={(e) => setBet(e.target.value)} />
        {needCode ? (
          <button className="btn btn-primary w-full" onClick={() => void saveCode()}>حفظ الرقم</button>
        ) : (
          <div className="flex gap-2">
            <button className="btn flex-1" style={{ background: '#b91c1c', color: '#fff' }}
              onClick={() => void play('red')}>أحمر</button>
            <button className="btn flex-1" style={{ background: '#1d4ed8', color: '#fff' }}
              onClick={() => void play('blue')}>أزرق</button>
          </div>
        )}
        {history.length > 0 && (
          <p className="mt-3 text-lg">{history.map((h) => (h === 'red' ? '🔴' : '🔵')).join(' ')}</p>
        )}
        {msg && <p className="mt-2">{msg}</p>}
        <button className="btn btn-ghost mt-3" onClick={onClose}>اقفل</button>
      </div>
    </div>
  );
}
