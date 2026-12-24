import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';

interface Policy { warnings_for_temp_ban: number; warnings_for_permanent_ban: number; temp_bans_for_permanent: number; warning_expiry_days: number; temp_ban_hours: number }

export default function Rules() {
  const { t } = useTranslation();
  const q = useQuery('rules', () => unwrap<{ value: Policy }>(supabase.from('system_settings').select('value').eq('key', 'moderation_policy').single()));
  const p = q.data?.value;
  return (
    <div className="space-y-4 max-w-2xl">
      <h1 className="text-2xl font-semibold">{t('rules.title')}</h1>
      <p className="muted">{t('rules.intro')}</p>
      {p && (
        <ul className="card space-y-2 list-disc ps-6">
          <li>{t('rules.tempBan', { warnings: p.warnings_for_temp_ban, hours: p.temp_ban_hours })}</li>
          <li>{t('rules.permWarnings', { warnings: p.warnings_for_permanent_ban })}</li>
          <li>{t('rules.permTemp', { count: p.temp_bans_for_permanent })}</li>
          <li>{t('rules.expiry', { days: p.warning_expiry_days })}</li>
          <li>{t('rules.serious')}</li>
        </ul>
      )}
      <p className="muted">{t('rules.websiteOnly')}</p>
    </div>
  );
}
