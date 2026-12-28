import { Link, Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../features/auth/AuthContext';

// Branches are for members only: a plain login is enough, even while the
// profile row is still being set up.
export function RequireLogin({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const { t } = useTranslation();
  const loc = useLocation();
  if (loading) return <p className="muted">{t('common.loading')}</p>;
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  return <>{children}</>;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, profile, loading, signOut } = useAuth();
  const { t } = useTranslation();
  const loc = useLocation();
  if (loading) return <p className="muted">{t('common.loading')}</p>;
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (!profile) {
    return (
      <div className="space-y-3">
        <p className="error">{t('errors.generic')}</p>
        <button className="btn btn-ghost" onClick={() => void signOut()}>
          {t('nav.logout')}
        </button>
      </div>
    );
  }
  if (profile.status !== 'active') {
    return (
      <div className="space-y-3">
        <p className="error">{t('errors.account_restricted')}</p>
        <Link to="/support" className="btn btn-ghost">
          {t('nav.support')}
        </Link>{' '}
        <button className="btn btn-ghost" onClick={() => void signOut()}>
          {t('nav.logout')}
        </button>
      </div>
    );
  }
  return <>{children}</>;
}

// UI-level convenience only. Real enforcement happens in the database (RLS + RPC checks).
export function RequirePermission({ perm, children }: { perm: string; children: ReactNode }) {
  const { can, loading } = useAuth();
  const { t } = useTranslation();
  if (loading) return <p className="muted">{t('common.loading')}</p>;
  if (!can(perm)) return <p className="error">{t('admin.noAccess')}</p>;
  return <>{children}</>;
}

// Admin area: members.view holders, or a Guild Admiral (who only gets their own guild's rank requests).
export function RequireAdminArea({ children }: { children: ReactNode }) {
  const { can, isAdmiral, isAdmin, loading } = useAuth();
  const { t } = useTranslation();
  if (loading) return <p className="muted">{t('common.loading')}</p>;
  if (!can('members.view') && !isAdmiral && !isAdmin)
    return <p className="error">{t('admin.noAccess')}</p>;
  return <>{children}</>;
}

// Control panel: the two protected admins only. The server enforces the
// same rule in control_overview() and the audit log policy.
export function RequireProtected({ children }: { children: ReactNode }) {
  const { isProtected, loading } = useAuth();
  const { t } = useTranslation();
  if (loading) return <p className="muted">{t('common.loading')}</p>;
  if (!isProtected) return <p className="error">{t('admin.noAccess')}</p>;
  return <>{children}</>;
}
