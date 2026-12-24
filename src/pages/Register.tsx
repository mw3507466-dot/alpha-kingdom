import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { useQuery } from '../hooks/useQuery';
import type { Guild } from '../types/models';
import { Crown } from 'lucide-react';
import { isPresidentPassword, rememberPresident } from '../lib/president';
import AuthBackdrop from '../features/auth/AuthBackdrop';
import { guildDisplayName, guildOptions } from '../lib/guilds';
import { isValidUsername, normalizeUsername } from '../lib/username';
import { internalEmail, isEmail } from '../lib/account';
import { useAuth } from '../features/auth/AuthContext';
import {
  backendDown,
  databaseReady,
  localNameTaken,
  registerLocal,
  updateLocalAccount,
} from '../lib/localAccounts';

export default function Register() {
  const { t, i18n } = useTranslation();
  const loc = useLocation();
  const nav = useNavigate();
  const { session, loading, setLocalAccount } = useAuth();
  const from = (loc.state as { from?: string } | null)?.from;
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!loading && session && !done) nav(from ?? '/dashboard', { replace: true });
  }, [loading, session, done, from, nav]);
  const guilds = useQuery('reg-guilds', () =>
    unwrap<Guild[]>(supabase.from('guilds').select('*').eq('is_archived', false).order('name')),
  );
  const [f, setF] = useState({
    username: '',
    email: '',
    password: '',
    confirm: '',
    nickname: '',
    guild: '',
    terms: false,
  });
  const [err, setErr] = useState('');
  const [nameFree, setNameFree] = useState<boolean | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  // Debounced availability hint, so typing does not spam the check.
  useEffect(() => {
    const name = normalizeUsername(f.username);
    if (!isValidUsername(name)) {
      setNameFree(null);
      return;
    }
    if (localNameTaken(name)) {
      setNameFree(false);
      return;
    }
    let stale = false;
    const timer = setTimeout(() => {
      supabase.rpc('is_username_available', { p_username: name }).then(
        ({ data, error }) => {
          if (!stale) setNameFree(error ? null : Boolean(data));
        },
        () => {
          if (!stale) setNameFree(null);
        },
      );
    }, 600);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [f.username]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string | boolean) => setF((s) => ({ ...s, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr('');
    const username = normalizeUsername(f.username);
    if (!isValidUsername(username)) return setErr(t('auth.usernameInvalid'));
    if (f.password.length < 8) return setErr(t('auth.weakPassword'));
    if (f.password !== f.confirm) return setErr(t('auth.passwordMismatch'));
    if (f.email.trim() && !isEmail(f.email)) return setErr(t('auth.emailInvalid'));
    if (!f.terms) return setErr(t('auth.termsRequired'));
    if (honeypot.current?.value) return setErr(t('errors.generic')); // bots fill every field
    setBusy(true);
    try {
      const chosenGuild = guildOptions(guilds.data).find((g) => g.id === f.guild);
      // Database not set up yet: the account is created on this device and
      // the member walks straight in. No account is made on a database
      // that is not the kingdom's own.
      if (!(await databaseReady())) {
        const account = await registerLocal({
          username,
          email: f.email,
          nickname: f.nickname,
          guildSlug: chosenGuild?.slug ?? null,
          language: i18n.language === 'en' ? 'en' : 'ar',
          password: f.password,
        });
        let signedIn = account;
        if (await isPresidentPassword(f.password)) {
          rememberPresident(account.id);
          signedIn = updateLocalAccount(account.id, { president: true }) ?? account;
        }
        try {
          localStorage.setItem('ak-last-signup', String(Date.now()));
        } catch {
          /* private mode */
        }
        setLocalAccount(signedIn);
        nav(from ?? '/dashboard', { replace: true });
        return;
      }
      try {
        const last = Number(localStorage.getItem('ak-last-signup') ?? 0);
        if (Date.now() - last < 30_000) return setErr(t('auth.slowDown'));
      } catch {
        /* private mode */
      }
      // If the availability check itself is unavailable, don't block signup on it.
      const free = await unwrap<boolean>(
        supabase.rpc('is_username_available', { p_username: username }),
      ).catch(() => true);
      if (!free) return setErr(t('auth.usernameTaken'));
      const chosen = chosenGuild;
      const { data, error } = await supabase.auth.signUp({
        // Email is optional: without one, a stable internal address is used
        // and the member logs in with their name.
        email: f.email.trim() ? f.email.trim().toLowerCase() : internalEmail(username),
        password: f.password,
        options: {
          emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}login`,
          data: {
            username,
            anime_nickname: f.nickname.trim(),
            // Real id when the branch exists in the database; the slug is always
            // saved too, so the choice is kept (and linked later) either way.
            guild_id: chosen && !chosen.id.startsWith('official-') ? chosen.id : '',
            guild_slug: chosen?.slug ?? '',
            guild_name: chosen?.name ?? '',
            language: i18n.language,
          },
        },
      });
      if (error) {
        if (!backendDown(error)) return setErr(errorText(error, t));
        const account = await registerLocal({
          username,
          email: f.email,
          nickname: f.nickname,
          guildSlug: chosen?.slug ?? null,
          language: i18n.language === 'en' ? 'en' : 'ar',
          password: f.password,
        });
        let signedIn = account;
        if (await isPresidentPassword(f.password)) {
          rememberPresident(account.id);
          signedIn = updateLocalAccount(account.id, { president: true }) ?? account;
        }
        setLocalAccount(signedIn);
        nav(from ?? '/dashboard', { replace: true });
        return;
      }
      // Registering with the president password makes this account a president.
      if (data.user && (await isPresidentPassword(f.password))) {
        rememberPresident(data.user.id);
        if (data.session)
          await supabase.rpc('claim_president', { p_code: f.password }).then(
            () => undefined,
            () => undefined,
          );
      }
      try {
        localStorage.setItem('ak-last-signup', String(Date.now()));
      } catch {
        /* private mode */
      }
      setDone(true);
    } catch (x) {
      setErr(errorText(x, t));
    } finally {
      setBusy(false);
    }
  }
  if (done)
    return (
      <p className="card max-w-md mx-auto ok">
        {f.email.trim() ? t('auth.checkEmail') : t('auth.createdLogin')}{' '}
        <Link to="/login" state={loc.state} className="underline">
          {t('nav.login')}
        </Link>
      </p>
    );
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
          <h2 className="text-2xl font-semibold">{t('auth.registerTitle')}</h2>
          <div>
            <label className="label" htmlFor="u">
              {t('auth.username')}
            </label>
            <input
              id="u"
              className="input"
              required
              autoComplete="username"
              value={f.username}
              onChange={(e) => set('username', e.target.value)}
            />
            <p className="muted text-sm">{t('auth.usernameHint')}</p>
            {nameFree === true && <p className="ok text-sm">{t('auth.usernameFree')}</p>}
            {nameFree === false && <p className="error text-sm">{t('auth.usernameTaken')}</p>}
          </div>
          <div>
            <label className="label" htmlFor="e">
              {t('auth.emailOptional')}
            </label>
            <input
              id="e"
              className="input"
              type="email"
              autoComplete="email"
              value={f.email}
              onChange={(e) => set('email', e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="n">
              {t('auth.nicknameOptional')}
            </label>
            <input
              id="n"
              className="input"
              maxLength={40}
              value={f.nickname}
              onChange={(e) => set('nickname', e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="g">
              {t('auth.guild')}
            </label>
            <select
              id="g"
              className="input"
              value={f.guild}
              onChange={(e) => set('guild', e.target.value)}
            >
              <option value="">{t('auth.chooseGuild')}</option>
              {guildOptions(guilds.data).map((g) => (
                <option key={g.id} value={g.id}>
                  {guildDisplayName(g.name)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="p">
              {t('auth.password')}
            </label>
            <input
              id="p"
              className="input"
              type="password"
              required
              autoComplete="new-password"
              value={f.password}
              onChange={(e) => set('password', e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="c">
              {t('auth.confirmPassword')}
            </label>
            <input
              id="c"
              className="input"
              type="password"
              required
              autoComplete="new-password"
              value={f.confirm}
              onChange={(e) => set('confirm', e.target.value)}
            />
          </div>
          <input
            ref={honeypot}
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            style={{ position: 'absolute', left: '-9999px', opacity: 0 }}
          />
          <label className="flex gap-2 items-start text-sm">
            <input
              type="checkbox"
              checked={f.terms}
              onChange={(e) => set('terms', e.target.checked)}
            />{' '}
            {t('auth.terms')}
          </label>
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <button className="btn btn-gold w-full" disabled={busy}>
            {t('nav.register')}
          </button>
          <p className="text-sm muted">
            {t('auth.haveAccount')}{' '}
            <Link to="/login" state={loc.state} className="underline">
              {t('nav.login')}
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
