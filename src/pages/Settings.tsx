import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAuth } from '../features/auth/AuthContext';
import { applyLanguage, applyTheme, type Lang } from '../lib/i18n';
import { errorText } from '../lib/errors';
import { backendDown, localNameTaken, updateLocalAccount } from '../lib/localAccounts';
import { isValidUsername, normalizeUsername } from '../lib/username';

const TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

// Shrink a picked picture to at most 256px so it fits on the account kept
// on this device, whatever size the phone camera made it.
async function downscale(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('bad_image'));
      el.src = url;
    });
    const scale = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('bad_image');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function Settings() {
  const { t } = useTranslation();
  const { profile, refresh, isLocal, setLocalAccount } = useAuth();
  const [username, setUsername] = useState(profile?.username ?? '');
  const [name, setName] = useState(profile?.anime_nickname ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [contact, setContact] = useState(profile?.contact ?? '');
  const [language, setLanguage] = useState<Lang>(profile?.language ?? 'ar');
  const [theme, setTheme] = useState<'dark' | 'light'>(profile?.theme ?? 'dark');
  const [avatar, setAvatar] = useState(profile?.avatar_url ?? '');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!profile) return null;

  // Language and theme apply the moment they are picked, and a local
  // account keeps the choice right away instead of waiting for Save.
  function pickLanguage(next: Lang) {
    setLanguage(next);
    applyLanguage(next);
    if (isLocal) {
      const updated = updateLocalAccount(profile!.id, { language: next });
      if (updated) setLocalAccount(updated);
    }
  }
  function pickTheme(next: 'dark' | 'light') {
    setTheme(next);
    applyTheme(next);
    if (isLocal) {
      const updated = updateLocalAccount(profile!.id, { theme: next });
      if (updated) setLocalAccount(updated);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const nextUsername = normalizeUsername(username);
      if (!isValidUsername(nextUsername)) {
        setMsg({ ok: false, text: t('settings.usernameInvalid') });
        return;
      }
      if (isLocal) {
        if (
          nextUsername.toLowerCase() !== profile!.username.toLowerCase() &&
          localNameTaken(nextUsername)
        ) {
          setMsg({ ok: false, text: t('settings.usernameTaken') });
          return;
        }
        const updated = updateLocalAccount(profile!.id, {
          username: nextUsername,
          nickname: name.trim() || nextUsername,
          bio: bio.trim(),
          contact: contact.trim(),
          language,
          theme,
        });
        if (updated) setLocalAccount(updated);
        applyLanguage(language);
        applyTheme(theme);
        setMsg({ ok: true, text: t('common.saved') });
        return;
      }
      if (nextUsername !== profile!.username) {
        const changed = await supabase.rpc('change_username', { p_new: nextUsername });
        if (changed.error) return setMsg({ ok: false, text: errorText(changed.error, t) });
      }
      const { error } = await supabase
        .from('profiles')
        .update({
          anime_nickname: name.trim() || nextUsername,
          bio: bio.trim(),
          contact: contact.trim(),
          language,
          theme,
        })
        .eq('id', profile!.id);
      if (error) {
        await refresh();
        return setMsg({ ok: false, text: errorText(error, t) });
      }
      applyLanguage(language);
      applyTheme(theme);
      setMsg({ ok: true, text: t('common.saved') });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  // Keep the picture on the on-device account; returns false when this
  // account is not registered on this device.
  async function saveLocalAvatar(file: File): Promise<boolean> {
    const dataUrl = await downscale(file);
    const updated = updateLocalAccount(profile!.id, { avatar: dataUrl });
    if (!updated) return false;
    setLocalAccount(updated);
    setAvatar(dataUrl);
    return true;
  }

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busy) return;
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024)
      return setMsg({ ok: false, text: t('settings.avatarInvalid') });
    setBusy(true);
    try {
      if (isLocal) {
        if (await saveLocalAvatar(file)) setMsg({ ok: true, text: t('common.saved') });
        else setMsg({ ok: false, text: t('settings.avatarInvalid') });
        return;
      }
      const ext = TYPES[file.type];
      if (!ext || file.size > 2 * 1024 * 1024)
        return setMsg({ ok: false, text: t('settings.avatarInvalid') });
      const path = `${profile!.id}/avatar.${ext}`;
      const up = await supabase.storage
        .from('avatars')
        .upload(path, file, { upsert: true, contentType: file.type });
      if (up.error) {
        // Storage not set up yet: the downscaled copy on this device still
        // shows as the profile picture.
        if (backendDown(up.error) && (await saveLocalAvatar(file)))
          return setMsg({ ok: true, text: t('common.saved') });
        return setMsg({ ok: false, text: errorText(up.error, t) });
      }
      const url = `${supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
      const { error } = await supabase
        .from('profiles')
        .update({ avatar_url: url })
        .eq('id', profile!.id);
      if (error) return setMsg({ ok: false, text: errorText(error, t) });
      setAvatar(url);
      setMsg({ ok: true, text: t('common.saved') });
      await refresh();
    } catch (x) {
      setMsg({ ok: false, text: errorText(x, t) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="card max-w-lg space-y-4">
      <h1 className="text-2xl font-semibold">{t('settings.title')}</h1>
      <div>
        <label className="label" htmlFor="av">
          {t('settings.avatar')}
        </label>
        {avatar && (
          <img
            src={avatar}
            alt={t('settings.avatar')}
            className="w-20 h-20 rounded-full object-cover mb-2"
          />
        )}
        <input
          id="av"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(e) => void upload(e)}
        />
        <p className="muted text-sm">{t('settings.avatarRules')}</p>
      </div>
      <div>
        <label className="label" htmlFor="username">
          {t('settings.username')}
        </label>
        <input
          id="username"
          className="input"
          maxLength={40}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <p className="muted text-sm">{t('settings.usernameNote')}</p>
      </div>
      <div>
        <label className="label" htmlFor="display-name">
          {t('settings.displayName')}
        </label>
        <input
          id="display-name"
          className="input"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="bio">
          {t('profile.bio')}
        </label>
        <textarea
          id="bio"
          className="input"
          rows={4}
          maxLength={500}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="contact">
          {t('profile.contact')}
        </label>
        <input
          id="contact"
          className="input"
          dir="ltr"
          maxLength={80}
          placeholder="@username / +20..."
          value={contact}
          onChange={(e) => setContact(e.target.value)}
        />
        <p className="muted text-sm">{t('settings.contactNote')}</p>
      </div>
      <div>
        <label className="label" htmlFor="lg">
          {t('settings.language')}
        </label>
        <select
          id="lg"
          className="input"
          value={language}
          onChange={(e) => pickLanguage(e.target.value as Lang)}
        >
          <option value="ar">العربية</option>
          <option value="en">English</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="th">
          {t('settings.theme')}
        </label>
        <select
          id="th"
          className="input"
          value={theme}
          onChange={(e) => pickTheme(e.target.value as 'dark' | 'light')}
        >
          <option value="dark">{t('settings.dark')}</option>
          <option value="light">{t('settings.light')}</option>
        </select>
      </div>
      <p className="muted text-sm">{t('settings.restricted')}</p>
      {msg && (
        <p className={msg.ok ? 'ok' : 'error'} role="alert">
          {msg.text}
        </p>
      )}
      <button className="btn btn-gold" disabled={busy}>
        {busy ? t('common.loading') : t('common.save')}
      </button>
    </form>
  );
}
