import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAuth } from '../features/auth/AuthContext';
import { applyLanguage, applyTheme, type Lang } from '../lib/i18n';
import { errorText } from '../lib/errors';
import { updateLocalAccount } from '../lib/localAccounts';

const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export default function Settings() {
  const { t } = useTranslation();
  const { profile, refresh, isLocal, setLocalAccount } = useAuth();
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [language, setLanguage] = useState<Lang>(profile?.language ?? 'ar');
  const [theme, setTheme] = useState<'dark' | 'light'>(profile?.theme ?? 'dark');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!profile) return null;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (isLocal) {
      const updated = updateLocalAccount(profile!.id, { bio: bio.trim(), language, theme });
      if (updated) setLocalAccount(updated);
      applyLanguage(language); applyTheme(theme);
      setMsg({ ok: true, text: t('common.saved') });
      return;
    }
    const { error } = await supabase.from('profiles').update({ bio: bio.trim(), language, theme }).eq('id', profile!.id);
    if (error) return setMsg({ ok: false, text: errorText(error, t) });
    applyLanguage(language); applyTheme(theme);
    setMsg({ ok: true, text: t('common.saved') });
    await refresh();
  }
  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = TYPES[file.type];
    if (!ext || file.size > 2 * 1024 * 1024) return setMsg({ ok: false, text: t('settings.avatarInvalid') });
    const path = `${profile!.id}/avatar.${ext}`;
    const up = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type });
    if (up.error) return setMsg({ ok: false, text: errorText(up.error, t) });
    const url = `${supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', profile!.id);
    if (error) return setMsg({ ok: false, text: errorText(error, t) });
    setMsg({ ok: true, text: t('common.saved') });
    await refresh();
  }
  return (
    <form onSubmit={save} className="card max-w-lg space-y-4">
      <h1 className="text-2xl font-semibold">{t('settings.title')}</h1>
      <div><label className="label" htmlFor="av">{t('settings.avatar')}</label>
        <input id="av" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void upload(e)} />
        <p className="muted text-sm">{t('settings.avatarRules')}</p></div>
      <div><label className="label" htmlFor="bio">{t('profile.bio')}</label>
        <textarea id="bio" className="input" rows={4} maxLength={500} value={bio} onChange={(e) => setBio(e.target.value)} /></div>
      <div><label className="label" htmlFor="lg">{t('settings.language')}</label>
        <select id="lg" className="input" value={language} onChange={(e) => setLanguage(e.target.value as Lang)}>
          <option value="ar">العربية</option><option value="en">English</option></select></div>
      <div><label className="label" htmlFor="th">{t('settings.theme')}</label>
        <select id="th" className="input" value={theme} onChange={(e) => setTheme(e.target.value as 'dark' | 'light')}>
          <option value="dark">{t('settings.dark')}</option><option value="light">{t('settings.light')}</option></select></div>
      <p className="muted text-sm">{t('settings.restricted')}</p>
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="alert">{msg.text}</p>}
      <button className="btn btn-gold">{t('common.save')}</button>
    </form>
  );
}
