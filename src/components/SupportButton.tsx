import { useTranslation } from 'react-i18next';

// The one support entry point: the support group, with the warning that
// a small problem belongs in a report, not in the group.
export const SUPPORT_GROUP_URL =
  'https://chat.whatsapp.com/FZnGLyUQuvfH9QrDZocl9N?s=cl&p=a&iam=2';

export default function SupportButton() {
  const { t } = useTranslation();
  return (
    <div className="space-y-2" style={{ textAlign: 'center' }}>
      <a
        className="btn" style={{ background: '#b91c1c', color: '#fff', borderColor: '#ef4444' }}
        href={SUPPORT_GROUP_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t('support.talk')}
      </a>
      <p className="error text-sm">{t('support.warning')}</p>
    </div>
  );
}
