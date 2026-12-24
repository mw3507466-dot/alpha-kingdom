import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';

export default function Login() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) return setErr(errorText(error, t));
      nav((loc.state as { from?: string } | null)?.from ?? '/dashboard');
    } catch (x) {
      setErr(errorText(x, t));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="card max-w-md mx-auto space-y-4">
      <h1 className="text-2xl font-semibold">{t('auth.loginTitle')}</h1>
      <div><label className="label" htmlFor="email">{t('auth.email')}</label>
        <input id="email" className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div><label className="label" htmlFor="pw">{t('auth.password')}</label>
        <input id="pw" className="input" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn btn-gold w-full" disabled={busy}>{t('nav.login')}</button>
      <p className="text-sm"><Link to="/forgot-password" className="underline">{t('auth.forgot')}</Link></p>
      <p className="text-sm muted">{t('auth.noAccount')} <Link to="/register" className="underline">{t('nav.register')}</Link></p>
    </form>
  );
}
