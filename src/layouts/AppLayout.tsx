import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell, LogOut, Moon, Sun, Languages } from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext';
import { applyLanguage, applyTheme, type Lang } from '../lib/i18n';
import { supabase, isConfigured } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { updateLocalAccount } from '../lib/localAccounts';
import { SecretCard, useSecretCard } from '../components/SecretCard';

export default function AppLayout() {
  const { t, i18n } = useTranslation();
  const {
    profile,
    session,
    loading,
    can,
    isAdmiral,
    isAdmin,
    isProtected,
    isPresident,
    isLocal,
    setLocalAccount,
    signOut,
  } = useAuth();
  const { pathname } = useLocation();
  const navRef = useRef<HTMLElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const secret = useSecretCard();
  useEffect(() => setMenuOpen(false), [pathname]);

  // On phones the nav is one swipeable row: bring the current page's
  // item into view instead of leaving it hidden off the edge.
  useEffect(() => {
    const active = navRef.current?.querySelector('[aria-current="page"]');
    if (active && typeof active.scrollIntoView === 'function')
      active.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [pathname, session, profile?.username]);
  const nav = useNavigate();
  const lang = i18n.language as Lang;
  const [theme, setTheme] = useState<'dark' | 'light'>(
    document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  );

  useEffect(() => {
    if (profile?.theme) setTheme(profile.theme);
  }, [profile?.theme]);
  const unread = useQuery(`unread:${session?.user.id ?? 'anon'}:${pathname}`, async () => {
    if (!session) return 0;
    if (isLocal) {
      try {
        const list = JSON.parse(localStorage.getItem('ak-notifications') ?? '[]') as {
          is_read?: boolean;
          user_id?: string | null;
        }[];
        return Array.isArray(list)
          ? list.filter((n) => !n.is_read && (!n.user_id || n.user_id === session.user.id)).length
          : 0;
      } catch {
        return 0;
      }
    }
    const { count } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('is_read', false);
    return count ?? 0;
  });

  async function setLang(l: Lang) {
    applyLanguage(l);
    if (profile && isLocal) {
      const updated = updateLocalAccount(profile.id, { language: l });
      if (updated) setLocalAccount(updated);
    } else if (profile)
      await supabase.from('profiles').update({ language: l }).eq('id', profile.id);
  }
  async function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    setTheme(next);
    if (profile && isLocal) {
      const updated = updateLocalAccount(profile.id, { theme: next });
      if (updated) setLocalAccount(updated);
    } else if (profile)
      await supabase.from('profiles').update({ theme: next }).eq('id', profile.id);
  }

  const link = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-1 rounded-lg whitespace-nowrap ${isActive ? 'bg-[var(--surface-2)] text-[var(--gold)]' : 'muted'}`;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="app-header border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
          <Link to="/" className="brand text-xl font-bold" onClick={secret.tap}>
            Alpha Kingdom{' '}
            <span className="text-base" lang="ar">
              · مملكة ألفا
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              className="btn btn-ghost"
              onClick={() => void setLang(lang === 'ar' ? 'en' : 'ar')}
              aria-label={t('nav.language')}
            >
              <Languages size={16} /> <span className="btn-label">{lang === 'ar' ? 'English' : 'العربية'}</span>
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => void toggleTheme()}
              aria-label={t('nav.theme')}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            {loading ? null : session ? (
              <>
                <Link
                  to="/notifications"
                  className="btn btn-ghost relative"
                  aria-label={t('nav.notifications')}
                >
                  <Bell size={16} />
                  {!!unread.data && <span className="badge">{unread.data}</span>}
                </Link>
                <button
                  className="btn btn-ghost"
                  onClick={() => void signOut().then(() => nav('/'))}
                >
                  <LogOut size={16} /> <span className="btn-label">{t('nav.logout')}</span>
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost">
                  {t('nav.login')}
                </Link>
                <Link to="/register" className="btn btn-gold">
                  {t('nav.register')}
                </Link>
              </>
            )}
          </div>
        </div>
        <div className="nav-toggle-wrap max-w-6xl mx-auto px-4 pb-2">
          <button
            type="button"
            className="btn btn-ghost nav-toggle"
            aria-expanded={menuOpen}
            aria-controls="main-nav"
            onClick={() => setMenuOpen((v) => !v)}
          >
            {t('nav.home')} <span aria-hidden="true">{menuOpen ? '▴' : '▾'}</span>
          </button>
        </div>
        <nav
          ref={navRef}
          id="main-nav"
          className={`main-nav max-w-6xl mx-auto px-4 pb-2 flex gap-1 ${menuOpen ? 'nav-open' : ''}`}
          aria-label="التنقل الرئيسي"
        >
          <NavLink to="/" end className={link}>
            {t('nav.home')}
          </NavLink>
          {session && (
            <NavLink to="/dashboard" className={link}>
              {t('nav.dashboard')}
            </NavLink>
          )}
          {session && profile && (
            <NavLink to={`/members/${encodeURIComponent(profile.username)}`} className={link}>
              {t('nav.profile')}
            </NavLink>
          )}
          <NavLink to="/guilds" className={link}>
            {t('nav.guilds')}
          </NavLink>
          <NavLink to="/programmers" className={link}>
            {t('nav.programmers')}
          </NavLink>
          <NavLink to="/members" className={link}>
            {t('nav.members')}
          </NavLink>
          <NavLink to="/games" className={link}>
            🎰 {t('nav.games')}
          </NavLink>
          <NavLink to="/rewards" className={link}>
            🏆 {t('nav.rewards')}
          </NavLink>
          <NavLink to="/shop" className={link}>
            🛍️ {t('nav.shop')}
          </NavLink>
          <NavLink to="/bank" className={link}>
            🏦 {t('nav.bank')}
          </NavLink>
          <NavLink to="/assistant" className={link}>
            🤖 {t('nav.assistant')}
          </NavLink>
          <NavLink to="/ranks" className={link}>
            {t('nav.ranks')}
          </NavLink>
          <NavLink to="/news" className={link}>
            {t('nav.news')}
          </NavLink>
          {session && (
            <NavLink to="/wallet" className={link}>
              {t('nav.wallet')}
            </NavLink>
          )}
          <NavLink to="/leadership" className={link}>
            {t('nav.leadership')}
          </NavLink>
          <NavLink to="/rules" className={link}>
            {t('nav.rules')}
          </NavLink>
          {session && isAdmin && (
            <NavLink to="/reports" className={link}>
              {t('nav.reports')}
            </NavLink>
          )}
          <NavLink to="/help" className={link}>
            {t('nav.help')}
          </NavLink>
          <NavLink to="/support" className={link}>
            {t('nav.support')}
          </NavLink>
          {session && (
            <NavLink to="/settings" className={link}>
              {t('nav.settings')}
            </NavLink>
          )}
          {session && isProtected && (
            <NavLink to="/control" className={link}>
              👑 {t('nav.control')}
            </NavLink>
          )}
          {(can('members.view') || isAdmiral || isAdmin) && (
            <NavLink to="/admin" className={link}>
              {isPresident ? '👑 ' : ''}
              {t('nav.admin')}
            </NavLink>
          )}
        </nav>
      </header>
      {secret.open && <SecretCard onClose={() => secret.setOpen(false)} />}
      {!isConfigured && <p className="error text-center p-3">{t('common.backendMissing')}</p>}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
