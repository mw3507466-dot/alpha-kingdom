import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { databaseReady, resetLocalPassword, serverReachable } from '../lib/localAccounts';

// Password change for an account that lives on this device: name, current
// password, new password. Email reset needs the kingdom database, so while
// it is not set up this is the way back in.
function LocalReset() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === 'ar';
  const [name, setName] = useState('');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setErr('');
    setDone(false);
    if (next.length < 8) return setErr(t('auth.weakPassword'));
    if (next !== confirm) return setErr(t('auth.passwordMismatch'));
    setBusy(true);
    try {
      await resetLocalPassword(name, current, next);
      setDone(true);
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (x) {
      setErr(
        x instanceof Error && x.message === 'weak_password'
          ? t('auth.weakPassword')
          : errorText(x, t),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="card max-w-md mx-auto space-y-4">
      <h1 className="text-2xl font-semibold">{t('auth.forgotTitle')}</h1>
      <p className="muted text-sm">
        {ar
          ? 'استعادة كلمة السر بالبريد محتاجة قاعدة بيانات المملكة تكون متوصلة، وهي لسه مش جاهزة. حسابك على الجهاز ده، فغيّر كلمة السر من هنا باسمك وكلمة السر الحالية.'
          : 'Email password reset needs the kingdom database connected, and it is not ready yet. Your account lives on this device, so change the password here with your name and current password.'}
      </p>
      <div>
        <label className="label" htmlFor="rn">
          {t('auth.username')}
        </label>
        <input
          id="rn"
          className="input"
          required
          autoComplete="username"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="rc">
          {t('auth.password')}
        </label>
        <input
          id="rc"
          className="input"
          type="password"
          required
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="rnp">
          {t('auth.newPassword')}
        </label>
        <input
          id="rnp"
          className="input"
          type="password"
          required
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="rcf">
          {t('auth.confirmPassword')}
        </label>
        <input
          id="rcf"
          className="input"
          type="password"
          required
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </div>
      {done && <p className="ok">{t('auth.passwordUpdated')}</p>}
      {err && (
        <p className="error" role="alert">
          {err}
        </p>
      )}
      <button className="btn btn-gold w-full" disabled={busy}>
        {busy ? t('common.loading') : t('auth.updatePassword')}
      </button>
      <Link to="/login" className="underline text-sm">
        {t('nav.login')}
      </Link>
    </form>
  );
}

export function ForgotPassword() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    void databaseReady()
      .then(async (r) => r && (await serverReachable()))
      .then((r) => alive && setReady(r));
    return () => {
      alive = false;
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}reset-password`,
      });
      if (error) setErr(errorText(error, t));
      else setSent(true); // same message whether or not the email exists
    } catch (x) {
      setErr(errorText(x, t));
    } finally {
      setBusy(false);
    }
  }
  if (ready === false) return <LocalReset />;
  return (
    <form onSubmit={submit} className="card max-w-md mx-auto space-y-4">
      <h1 className="text-2xl font-semibold">{t('auth.forgotTitle')}</h1>
      <p className="muted text-sm">{t('auth.forgotEmailOnly')}</p>
      <div>
        <label className="label" htmlFor="fe">
          {t('auth.email')}
        </label>
        <input
          id="fe"
          className="input"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      {sent && <p className="ok">{t('auth.resetSent')}</p>}
      {err && (
        <p className="error" role="alert">
          {err}
        </p>
      )}
      <button className="btn btn-gold w-full" disabled={busy || ready === null}>
        {busy ? t('common.loading') : t('auth.sendReset')}
      </button>
      <div className="flex flex-wrap gap-3 text-sm">
        <Link to="/support" className="underline">
          {t('auth.contactSupport')}
        </Link>
        <Link to="/login" className="underline">
          {t('nav.login')}
        </Link>
      </div>
    </form>
  );
}

export function ResetPassword() {
  const { t } = useTranslation();
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setErr('');
    if (pw.length < 8) return setErr(t('auth.weakPassword'));
    if (pw !== confirm) return setErr(t('auth.passwordMismatch'));
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) setErr(errorText(error, t));
      else setDone(true);
    } catch (x) {
      setErr(errorText(x, t));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="card max-w-md mx-auto space-y-4">
      <h1 className="text-2xl font-semibold">{t('auth.forgotTitle')}</h1>
      <div>
        <label className="label" htmlFor="np">
          {t('auth.newPassword')}
        </label>
        <input
          id="np"
          className="input"
          type="password"
          required
          autoComplete="new-password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="npc">
          {t('auth.confirmPassword')}
        </label>
        <input
          id="npc"
          className="input"
          type="password"
          required
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </div>
      {done && <p className="ok">{t('auth.passwordUpdated')}</p>}
      {err && (
        <p className="error" role="alert">
          {err}
        </p>
      )}
      <button className="btn btn-gold w-full" disabled={busy}>
        {busy ? t('common.loading') : t('auth.updatePassword')}
      </button>
      <Link to="/login" className="underline text-sm">
        {t('nav.login')}
      </Link>
    </form>
  );
}
