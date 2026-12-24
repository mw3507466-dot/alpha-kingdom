import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';

export function ForgotPassword() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}reset-password`,
      });
      if (error) setErr(errorText(error, t));
      else setSent(true); // same message whether or not the email exists
    } catch (x) {
      setErr(errorText(x, t));
    }
  }
  return (
    <form onSubmit={submit} className="card max-w-md mx-auto space-y-4">
      <h1 className="text-2xl font-semibold">{t('auth.forgotTitle')}</h1>
      <div><label className="label" htmlFor="fe">{t('auth.email')}</label>
        <input id="fe" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      {sent && <p className="ok">{t('auth.resetSent')}</p>}
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn btn-gold w-full">{t('auth.sendReset')}</button>
      <Link to="/login" className="underline text-sm">{t('nav.login')}</Link>
    </form>
  );
}

export function ResetPassword() {
  const { t } = useTranslation();
  const [pw, setPw] = useState('');
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return setErr(t('auth.weakPassword'));
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) setErr(errorText(error, t));
      else setDone(true);
    } catch (x) {
      setErr(errorText(x, t));
    }
  }
  return (
    <form onSubmit={submit} className="card max-w-md mx-auto space-y-4">
      <h1 className="text-2xl font-semibold">{t('auth.forgotTitle')}</h1>
      <div><label className="label" htmlFor="np">{t('auth.newPassword')}</label>
        <input id="np" className="input" type="password" required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
      {done && <p className="ok">{t('auth.passwordUpdated')}</p>}
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn btn-gold w-full">{t('auth.updatePassword')}</button>
    </form>
  );
}
