import { readFileSync } from 'node:fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../src/lib/i18n';
import Assistant from '../../src/pages/Assistant';
import HelpCenter from '../../src/pages/HelpCenter';
import Register from '../../src/pages/Register';
import Rewards from '../../src/pages/Rewards';
import Shop from '../../src/pages/Shop';
import AppLayout from '../../src/layouts/AppLayout';

vi.mock('../../src/features/auth/AuthContext', () => ({
  useAuth: () => ({
    session: null,
    profile: null,
    loading: false,
    can: () => false,
    isAdmiral: false,
    isAdmin: false,
    isProtected: false,
    isPresident: false,
    isLocal: false,
    setLocalAccount: vi.fn(),
    signOut: vi.fn(),
  }),
}));

vi.mock('../../src/lib/supabase', () => {
  const chain = () => {
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'limit']) q[m] = () => q;
    q.then = (resolve: (v: unknown) => void) => resolve({ data: [], error: null });
    return q;
  };
  return {
    isConfigured: true,
    supabase: { from: () => chain(), rpc: async () => ({ data: true, error: null }) },
    unwrap: async (q: Promise<{ data: unknown }>) => (await q).data,
  };
});

beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});

describe('live guest experience fixes', () => {
  it('assistant send stays disabled until a question is typed', () => {
    render(<Assistant />);
    const send = screen.getByRole('button', { name: 'اسأل' });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText(/اكتب سؤالك/), {
      target: { value: 'إيه الأقسام؟' },
    });
    expect(send).toBeEnabled();
  });

  it('help search can be cleared and reset to show all', () => {
    render(
      <MemoryRouter>
        <HelpCenter />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByPlaceholderText(/ابحث في مركز المساعدة/), {
      target: { value: 'النقاط' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'بحث' }));
    fireEvent.click(screen.getByRole('button', { name: 'مسح' }));
    expect(screen.getByPlaceholderText(/ابحث في مركز المساعدة/)).toHaveValue('');
    fireEvent.change(screen.getByPlaceholderText(/ابحث في مركز المساعدة/), {
      target: { value: 'النقاط' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'عرض الكل' }));
    expect(screen.getByPlaceholderText(/ابحث في مركز المساعدة/)).toHaveValue('');
    expect(screen.getByText('التصنيفات')).toBeInTheDocument();
  });

  it('shop guest sees the guest balance and cannot buy', () => {
    render(
      <MemoryRouter>
        <Shop />
      </MemoryRouter>,
    );
    expect(document.body.textContent).toContain('200');
    for (const b of screen.getAllByRole('button', { name: 'تسجيل الدخول' })) {
      expect(b).toBeDisabled();
    }
  });

  it('rewards guest sees the same balance and disabled actions', () => {
    render(
      <MemoryRouter>
        <Rewards />
      </MemoryRouter>,
    );
    expect(document.body.textContent).toContain('200');
    const loginButtons = screen.getAllByRole('button', { name: 'تسجيل الدخول' });
    expect(loginButtons.length).toBeGreaterThan(0);
    for (const b of loginButtons) expect(b).toBeDisabled();
  });

  it('register error lands under its field and focuses it', () => {
    render(
      <MemoryRouter>
        <Register />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('اسم المستخدم'), { target: { value: 'بطل' } });
    fireEvent.change(screen.getByLabelText(/البريد الإلكتروني/), {
      target: { value: 'not-an-email' },
    });
    fireEvent.change(screen.getByLabelText('كلمة المرور'), {
      target: { value: 'kingdom-pass-1' },
    });
    fireEvent.change(screen.getByLabelText('تأكيد كلمة المرور'), {
      target: { value: 'kingdom-pass-1' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'إنشاء حساب' }));
    const email = screen.getByLabelText(/البريد الإلكتروني/);
    expect(screen.getByRole('alert')).toHaveTextContent(/مش مظبوط/);
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(document.activeElement).toBe(email);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('mobile nav scrolls the active item into view', () => {
    render(
      <MemoryRouter initialEntries={['/shop']}>
        <AppLayout />
      </MemoryRouter>,
    );
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('guild routes are public previews and light palette is restated', () => {
    const app = readFileSync('src/app/App.tsx', 'utf8');
    expect(app).toContain('<Route path="guilds" element={<GuildDirectory />} />');
    expect(app).toContain('<Route path="guilds/:slug" element={<GuildPage />} />');
    const css = readFileSync('src/styles/index.css', 'utf8');
    const lightBlocks = css.split("[data-theme='light']").slice(1);
    expect(lightBlocks.some((b) => b.includes('--surface: #ffffff'))).toBe(true);
    expect(css).toContain("[data-theme='light'] .auth-card");
  });
});
