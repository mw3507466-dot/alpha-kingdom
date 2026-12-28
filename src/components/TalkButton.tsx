import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAuth } from '../features/auth/AuthContext';
import TalkEditor from './TalkEditor';

// Talk to a title holder for 5000 coins. The server checks the contact
// and the balance first and only then deducts, so a missing number or a
// short balance never costs anything.
export const TALK_PRICE = 5000;

function whatsappHref(contact: string): string | null {
  const value = contact.trim();
  if (/^https:\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//i.test(value)) return value;
  if (value.startsWith('@')) {
    const name = value.slice(1).trim().toLowerCase();
    return /^[a-z0-9._]{3,35}$/.test(name) ? `https://wa.me/${name}` : null;
  }
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 ? `https://wa.me/${digits}` : null;
}

export default function TalkButton({
  userId,
  username,
  hasContact,
  price,
  contact: ownContact,
}: {
  userId: string | null;
  username: string | null;
  hasContact?: boolean | null;
  price?: number | null;
  contact?: string | null;
}) {
  const { t } = useTranslation();
  const { session, profile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [contact, setContact] = useState('');
  if (!userId || !username) return null;
  if (profile && profile.username === username)
    return <TalkEditor contact={ownContact} price={price} />;
  // No number saved means no button at all, just «غير متوفر».
  if (hasContact === false) return <span className="muted text-sm">{t('talk.unavailable')}</span>;

  async function talk() {
    if (!session) {
      setNote(t('talk.loginFirst'));
      return;
    }
    if (busy || contact) return;
    setBusy(true);
    setNote('');
    const { data, error } = await supabase.rpc('talk_to_leader', { p_user: userId });
    setBusy(false);
    if (error) {
      const text = error.message ?? '';
      if (text.includes('contact_unavailable')) setNote(t('talk.unavailable'));
      else if (text.includes('insufficient')) setNote(t('talk.insufficient'));
      else if (text.includes('same_user')) setNote(t('talk.sameUser'));
      else setNote(t('talk.failed'));
      return;
    }
    setContact(typeof data === 'string' ? data : '');
  }

  const href = contact ? whatsappHref(contact) : null;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" className="btn btn-ghost" disabled={busy || Boolean(contact)} onClick={() => void talk()}>
        💬 {t('talk.button')} •{' '}
        {(price ?? TALK_PRICE) > 0 ? `${price ?? TALK_PRICE} 🪙` : t('talk.free')}
      </button>
      {contact && (
        <span className="text-sm">
          {t('talk.contactIs')}{' '}
          {href ? (
            <a className="underline" href={href} target="_blank" rel="noopener noreferrer" dir="ltr">
              {contact}
            </a>
          ) : (
            <span dir="ltr">{contact}</span>
          )}
        </span>
      )}
      {note && <span className="muted text-sm">{note}</span>}
    </span>
  );
}
