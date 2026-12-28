import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { mergeContacts, readLocalContacts, type LocalContact } from '../lib/localContent';
import type { Contact } from '../types/models';

// Every support card gets a WhatsApp button: a saved link wins, a
// phone number becomes wa.me/<digits>, and an @username becomes
// wa.me/<username>, which is WhatsApp's own username link form.
function whatsappLink(c: LocalContact): string | null {
  const url = c.url?.trim();
  if (url && /^https:\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//i.test(url)) return url;
  const value = c.value.trim();
  if (value.startsWith('@')) {
    const name = value.slice(1).trim().toLowerCase();
    return /^[a-z0-9._]{3,35}$/.test(name) ? `https://wa.me/${name}` : null;
  }
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 ? `https://wa.me/${digits}` : null;
}

export function ContactList() {
  const { t, i18n } = useTranslation();
  const [copied, setCopied] = useState('');
  const [copyFailed, setCopyFailed] = useState('');
  const q = useQuery('contacts', () =>
    unwrap<Contact[]>(supabase.from('support_contacts').select('*').order('sort_order')),
  );
  // Contacts the admin panel saved on this device fill in while the
  // database table is not there; database contacts win when they exist.
  const contacts = mergeContacts(q.data ?? [], readLocalContacts());

  async function copy(c: LocalContact) {
    setCopyFailed('');
    try {
      await navigator.clipboard.writeText(c.value);
      setCopied(c.id);
      setTimeout(() => setCopied(''), 1500);
    } catch {
      // Say so instead of failing quietly; the value stays selectable.
      setCopyFailed(c.id);
    }
  }
  if (contacts.length === 0) {
    if (q.loading) return <p className="muted">{t('common.loading')}</p>;
    if (q.error)
      return (
        <div className="card space-y-3">
          <p className="error" role="alert">{t('support.loadFailed')}</p>
          <button className="btn btn-ghost" onClick={() => q.reload()}>{t('common.retry')}</button>
        </div>
      );
    return <p className="muted">{t('support.empty')}</p>;
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {contacts.map((c) => (
        <div key={c.id} className="card">
          <p className="muted text-sm">{i18n.language === 'ar' ? c.label_ar : c.label_en}</p>
          <p className="text-lg select-all" dir="ltr">
            {c.value}
          </p>
          {(i18n.language === 'ar' ? c.note_ar : c.note_en) && (
            <p className="muted text-sm">{i18n.language === 'ar' ? c.note_ar : c.note_en}</p>
          )}
          <div className="flex gap-2 mt-2 flex-wrap">
            <button className="btn btn-ghost" onClick={() => void copy(c)}>
              {copied === c.id ? t('common.copied') : t('common.copy')}
            </button>
            {whatsappLink(c) && (
              <a
                className="btn btn-gold"
                href={whatsappLink(c) as string}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('support.openWhatsapp')}
              </a>
            )}
          </div>
          {copyFailed === c.id && (
            <p className="error text-sm mt-2" role="alert">
              {t('support.copyFailed')}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

export default function Support() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('support.title')}</h1>
      <p className="muted">{t('support.note')}</p>
      <ContactList />
    </div>
  );
}
