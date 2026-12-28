import { useTranslation } from 'react-i18next';
import SupportButton from '../components/SupportButton';

// Support is one button to the support group. Ordinary problems go
// through a report first.
export default function Support() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('support.title')}</h1>
      <p className="muted">{t('support.note')}</p>
      <SupportButton />
    </div>
  );
}
