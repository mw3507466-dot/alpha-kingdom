import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '../../src/lib/i18n';
import { RequireLogin } from '../../src/app/guards';

let auth: { session: unknown; loading: boolean } = { session: null, loading: false };
vi.mock('../../src/features/auth/AuthContext', () => ({
  useAuth: () => auth,
}));

function LoginProbe() {
  const loc = useLocation();
  return <p>login from {(loc.state as { from?: string } | null)?.from}</p>;
}

function renderBranch() {
  return render(
    <MemoryRouter initialEntries={['/guilds/zero']}>
      <Routes>
        <Route
          path="/guilds/:slug"
          element={
            <RequireLogin>
              <p>branch page</p>
            </RequireLogin>
          }
        />
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('branch login guard', () => {
  it('sends guests to login and remembers the branch', () => {
    auth = { session: null, loading: false };
    renderBranch();
    expect(screen.getByText('login from /guilds/zero')).toBeInTheDocument();
    expect(screen.queryByText('branch page')).not.toBeInTheDocument();
  });

  it('lets logged-in members open the branch', () => {
    auth = { session: { user: { id: 'u1' } }, loading: false };
    renderBranch();
    expect(screen.getByText('branch page')).toBeInTheDocument();
  });

  it('waits while the session loads instead of bouncing members', () => {
    auth = { session: null, loading: true };
    renderBranch();
    expect(screen.queryByText('branch page')).not.toBeInTheDocument();
    expect(screen.queryByText(/login from/)).not.toBeInTheDocument();
  });
});
