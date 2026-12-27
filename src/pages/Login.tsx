import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { Crown } from 'lucide-react';
import { claimPresidentOnServer } from '../lib/president';
import AuthBackdrop from '../features/auth/AuthBackdrop';
import { loginEmailFor } from '../lib/account';
import { normalizeUsername } from '../lib/username';
import { useAuth } from '../features/auth/AuthContext';
import {
  backendDown,
  databaseReady,
  isNetworkError,
  loginLocal,
} from '../lib/localAccounts';

export default function Login() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const loc = useLocation();
  const { session, loading, setLocalAccount } = useAuth();
  const from = (loc.state as { from?: string } | null)?.from;
  const forGuilds = from?.startsWith('/guilds');
  // Already logged in: no login form, go where they were headed.
  useEffect(() => {
    if (!loading && session) nav(from ?? '/dashboard', { replace: true });
  }, [loading, session, from, nav]);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      // Database not set up yet: check the account kept on this device.
      // A wrong password is still refused, in Arabic, like the server's.
      if (!(await databaseReady())) {
        const account = await loginLocal(identifier, password);
        setLocalAccount(account);
        nav(from ?? '/dashboard');
        return;
      }
      // Name login uses the current username only; an old name has no
      // alias anymore and is refused instead of opening the account.
      let alias: unknown = null;
      if (!identifier.includes('@')) {
        const res = await supabase.rpc('login_alias', {
          p_username: normalizeUsername(identifier),
        });
        if (res.error && backendDown(res.error) && !isNetworkError(res.error)) {
          const account = await loginLocal(identifier, password);
          setLocalAccount(account);
          nav(from ?? '/dashboard');
          return;
        }
        if (res.error) return setErr(errorText(res.error, t));
        alias = res.data;
      }
      const email = loginEmailFor(identifier, alias);
      if (!email) return setErr(t('errors.username_not_found'));
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        // Only a dead/missing database falls back to the device account;
        // a real refusal (wrong password) is shown as it is.
        if (!backendDown(error)) return setErr(errorText(error, t));
        // Offline with no account on this device: report the connection,
        // not "user not found".
        const account = await loginLocal(identifier, password).catch((x: unknown) => {
          const missing = x instanceof Error && x.message === 'local_user_not_found';
          throw missing && isNetworkError(error) ? error : x;
        });
        setLocalAccount(account);
        nav(from ?? '/dashboard');
        return;
      }
      nav(from ?? '/dashboard');
      // Reload so the new president tools show up straight away.
      if (await claimPresidentOnServer(password)) window.location.reload();
    } catch (x) {
      setErr(errorText(x, t));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-shell">
      <AuthBackdrop />
      <div className="auth-grid">
        <div className="auth-hero">
          <Crown className="crown" size={44} />
          <h1 className="brand text-4xl md:text-5xl font-bold mt-2">Alpha Kingdom</h1>
          <p className="text-2xl" lang="ar">
            مملكة ألفا
          </p>
          <p className="text-xl font-semibold mt-4">{t('auth.heroTitle')}</p>
          <p className="max-w-md mt-2 opacity-90">{t('auth.heroText')}</p>
          <div className="auth-chips">
            <span className="auth-chip">{t('auth.chipBranches')}</span>
            <span className="auth-chip">{t('auth.chipAdmins')}</span>
            <span className="auth-chip">{t('auth.chipRanks')}</span>
            <span className="auth-chip">{t('auth.chipSalary')}</span>
          </div>
        </div>
        <form onSubmit={submit} className="auth-card space-y-4">
          <h2 className="text-2xl font-semibold">{t('auth.loginTitle')}</h2>
          {forGuilds && (
            <p className="ok" role="status">
              {t('auth.loginForGuilds')}
            </p>
          )}
          <div>
            <label className="label" htmlFor="email">
              {t('auth.identifier')}
            </label>
            <input
              id="email"
              className="input"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="pw">
              {t('auth.password')}
            </label>
            <input
              id="pw"
              className="input"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <button className="btn btn-gold w-full" disabled={busy}>
            {t('nav.login')}
          </button>
          <p className="text-sm">
            <Link to="/forgot-password" className="underline">
              {t('auth.forgot')}
            </Link>
          </p>
          <p className="text-sm muted">
            {t('auth.noAccount')}{' '}
            <Link to="/register" state={loc.state} className="underline">
              {t('nav.register')}
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
