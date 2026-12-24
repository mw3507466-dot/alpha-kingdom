import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import type { Contact } from '../types/models';

export function ContactList() {
  const { t, i18n } = useTranslation();
  const [copied, setCopied] = useState('');
  const q = useQuery('contacts', () => unwrap<Contact[]>(supabase.from('support_contacts').select('*').order('sort_order')));
  async function copy(c: Contact) {
    try {
      await navigator.clipboard.writeText(c.value);
      setCopied(c.id);
      setTimeout(() => setCopied(''), 1500);
    } catch {
      /* clipboard unavailable: the value is visible and selectable */
    }
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {q.data?.map((c) => (
        <div key={c.id} className="card">
          <p className="muted text-sm">{i18n.language === 'ar' ? c.label_ar : c.label_en}</p>
          <p className="text-lg select-all" dir="ltr">{c.value}</p>
          <div className="flex gap-2 mt-2 flex-wrap">
            <button className="btn btn-ghost" onClick={() => void copy(c)}>{copied === c.id ? t('common.copied') : t('common.copy')}</button>
            {c.url && <a className="btn btn-gold" href={c.url} target="_blank" rel="noopener noreferrer">{t('support.openWhatsapp')}</a>}
          </div>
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
