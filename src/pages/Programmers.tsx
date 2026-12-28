import { useTranslation } from 'react-i18next';
import { ContactList } from './Support';

// Programmers live in the top menu, not as a seventh section.
// Their cards are the support contacts, with the WhatsApp button.
export default function Programmers() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('programmers.title')}</h1>
      <p className="muted">{t('programmers.note')}</p>
      <ContactList />
    </div>
  );
}
