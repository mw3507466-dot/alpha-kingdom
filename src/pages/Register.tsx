import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { useQuery } from '../hooks/useQuery';
import type { Guild } from '../types/models';

export default function Register() {
  const { t, i18n } = useTranslation();
  const guilds = useQuery('reg-guilds', () => unwrap<Guild[]>(supabase.from('guilds').select('*').eq('is_archived', false).order('name')));
  const [f, setF] = useState({ username: '', email: '', password: '', confirm: '', nickname: '', guild: '', terms: false });
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string | boolean) => setF((s) => ({ ...s, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr('');
    if (!/^[A-Za-z0-9_]{3,24}$/.test(f.username)) return setErr(t('auth.usernameInvalid'));
    if (f.password.length < 8) return setErr(t('auth.weakPassword'));
    if (f.password !== f.confirm) return setErr(t('auth.passwordMismatch'));
    if (!f.terms) return setErr(t('auth.termsRequired'));
    setBusy(true);
    try {
      const free = await unwrap<boolean>(supabase.rpc('is_username_available', { p_username: f.username }));
      if (!free) return setErr(t('auth.usernameTaken'));
      const { error } = await supabase.auth.signUp({
        email: f.email.trim(),
        password: f.password,
        options: {
          emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}login`,
          data: { username: f.username, anime_nickname: f.nickname.trim(), guild_id: f.guild, language: i18n.language },
        },
      });
      if (error) return setErr(errorText(error, t));
      setDone(true);
    } catch (x) {
      setErr(errorText(x, t));
    } finally {
      setBusy(false);
    }
  }
  if (done) return <p className="card max-w-md mx-auto ok">{t('auth.checkEmail')}</p>;
  return (
    <form onSubmit={submit} className="card max-w-md mx-auto space-y-4">
      <h1 className="text-2xl font-semibold">{t('auth.registerTitle')}</h1>
      <div><label className="label" htmlFor="u">{t('auth.username')}</label>
        <input id="u" className="input" required autoComplete="username" value={f.username} onChange={(e) => set('username', e.target.value)} />
        <p className="muted text-sm">{t('auth.usernameHint')}</p></div>
      <div><label className="label" htmlFor="e">{t('auth.email')}</label>
        <input id="e" className="input" type="email" required autoComplete="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></div>
      <div><label className="label" htmlFor="n">{t('auth.nickname')}</label>
        <input id="n" className="input" required maxLength={40} value={f.nickname} onChange={(e) => set('nickname', e.target.value)} /></div>
      <div><label className="label" htmlFor="g">{t('auth.guild')}</label>
        <select id="g" className="input" required value={f.guild} onChange={(e) => set('guild', e.target.value)}>
          <option value="">{t('auth.chooseGuild')}</option>
          {guilds.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        {guilds.error && <p className="error text-sm">{t('errors.generic')}</p>}</div>
      <div><label className="label" htmlFor="p">{t('auth.password')}</label>
        <input id="p" className="input" type="password" required autoComplete="new-password" value={f.password} onChange={(e) => set('password', e.target.value)} /></div>
      <div><label className="label" htmlFor="c">{t('auth.confirmPassword')}</label>
        <input id="c" className="input" type="password" required autoComplete="new-password" value={f.confirm} onChange={(e) => set('confirm', e.target.value)} /></div>
      <label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={f.terms} onChange={(e) => set('terms', e.target.checked)} /> {t('auth.terms')}</label>
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn btn-gold w-full" disabled={busy}>{t('nav.register')}</button>
      <p className="text-sm muted">{t('auth.haveAccount')} <Link to="/login" className="underline">{t('nav.login')}</Link></p>
    </form>
  );
}
