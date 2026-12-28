import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '../../src/lib/i18n';
import { RequireProtected } from '../../src/app/guards';

let auth: { isProtected: boolean; loading: boolean } = { isProtected: false, loading: false };
vi.mock('../../src/features/auth/AuthContext', () => ({
  useAuth: () => auth,
}));

function renderControl() {
  return render(
    <MemoryRouter>
      <RequireProtected>
        <p>control panel</p>
      </RequireProtected>
    </MemoryRouter>,
  );
}

describe('protected control panel guard', () => {
  it('keeps non-protected members out', () => {
    auth = { isProtected: false, loading: false };
    renderControl();
    expect(screen.queryByText('control panel')).not.toBeInTheDocument();
  });

  it('lets a protected admin in', () => {
    auth = { isProtected: true, loading: false };
    renderControl();
    expect(screen.getByText('control panel')).toBeInTheDocument();
  });
});

describe('migration 52 control hardening', () => {
  const sql = readFileSync(
    'supabase/migrations/20260101000052_protected_control.sql',
    'utf8',
  );

  it('shows the audit log to protected admins only and locks it', () => {
    expect(sql).toContain('using (public.is_protected_admin(auth.uid()))');
    expect(sql).toContain(
      'revoke insert, update, delete on public.administration_audit_logs from anon, authenticated',
    );
    expect(sql).toContain('audit_log_immutable');
  });

  it('nobody can remove protection, not even the other protected admin', () => {
    expect(sql).toContain('protect_protected_admins');
    expect(sql).toContain("raise exception 'founder_protected'");
  });
});
