import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import '../../src/lib/i18n';
import App from '../../src/app/App';

// The kingdom database is not set up yet: every table answer is the real
// "table not found" one, and registration/login/counts must still work.
beforeAll(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            code: 'PGRST205',
            message: "Could not find the table 'public.guilds' in the schema cache",
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } },
        ),
    ),
  );
});

configure({ asyncUtilTimeout: 8000 });
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const go = (path: string) => {
  window.history.pushState({}, '', BASE + path);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

describe('member flow before the database is set up', () => {
  it('registers, counts, logs out, refuses a wrong password and logs back in', async () => {
    localStorage.clear();
    window.history.pushState({}, '', BASE + '/');
    render(<App />);

    // Home shows the real registered count, starting at zero.
    expect(await screen.findByText('الأعضاء المسجلون في المملكة')).toBeInTheDocument();
    await waitFor(() => expect(document.body.textContent).toContain('👑 0'));

    // Guests can preview the branches; participation needs an account.
    go('/guilds');
    expect(await screen.findByText(/تقدر تتصفح الأقسام/)).toBeInTheDocument();

    // Register into ZERO and land on the dashboard, already logged in.
    go('/register');
    fireEvent.change(await screen.findByLabelText('اسم المستخدم'), {
      target: { value: 'بطل المملكة' },
    });
    fireEvent.change(screen.getByLabelText('كلمة المرور'), {
      target: { value: 'kingdom-pass-1' },
    });
    fireEvent.change(screen.getByLabelText('تأكيد كلمة المرور'), {
      target: { value: 'kingdom-pass-1' },
    });
    fireEvent.change(screen.getByLabelText('القسم'), { target: { value: 'official-zero' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'إنشاء حساب' }));
    expect(await screen.findByText(/أهلاً بك، بطل المملكة/)).toBeInTheDocument();
    // Dashboard member count and only-logout header.
    await waitFor(() => expect(document.body.textContent).toMatch(/الأعضاء\s*1/));
    expect(screen.getByRole('button', { name: /تسجيل الخروج/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'إنشاء حساب' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'تسجيل الدخول' })).not.toBeInTheDocument();

    // Daily streak banner claims once and shows the halving countdown.
    expect(await screen.findByText(/سلسلة الدخول اليومية/)).toBeInTheDocument();
    expect(screen.getByText(/التنصيف الأسبوعي/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /خد مكافأة النهاردة/ }));
    expect(await screen.findByText(/خدت مكافأة النهاردة/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /خد مكافأة النهاردة/ })).not.toBeInTheDocument();

    // Home and branch counts include the new member, and the branch lists them.
    go('/');
    await waitFor(() => expect(document.body.textContent).toContain('👑 1'));
    go('/guilds/zero');
    expect(await screen.findByText('بطل المملكة')).toBeInTheDocument();
    expect(document.body.textContent).toContain('『 A.L.F. ♛ ZERO 』');

    // After logout the branch is a preview again, with a way back in.
    fireEvent.click(screen.getByRole('button', { name: /تسجيل الخروج/ }));
    await waitFor(() =>
      expect(screen.getAllByRole('link', { name: 'إنشاء حساب' }).length).toBeGreaterThan(0),
    );
    go('/guilds/zero');
    expect(await screen.findByText(/سجّل أو ادخل عشان تشارك/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('link', { name: 'تسجيل الدخول' }).at(-1)!);

    // Wrong password is refused in Arabic; the right one returns to ZERO.
    fireEvent.change(screen.getByLabelText('اسم المستخدم أو البريد الإلكتروني'), {
      target: { value: 'بطل المملكة' },
    });
    fireEvent.change(screen.getByLabelText('كلمة المرور'), {
      target: { value: 'wrong-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الدخول' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/غير صحيحة/);
    fireEvent.change(screen.getByLabelText('كلمة المرور'), {
      target: { value: 'kingdom-pass-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الدخول' }));
    expect(await screen.findByText('بطل المملكة')).toBeInTheDocument();
    expect(window.location.pathname).toBe(BASE + '/guilds/zero');

    // Skill games open for the member.
    go('/games');
    expect(await screen.findByText(/ألعاب المهارة/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /ضربات جزاء/ }).length).toBeGreaterThan(0);

    // The wheel shows its real odds.
    fireEvent.click(screen.getByRole('button', { name: /عجلة الحظ/ }));
    expect(await screen.findByText(/نسب عجلة الحظ/)).toBeInTheDocument();
    expect(document.body.textContent).toContain('×0 65%');
    expect(document.body.textContent).toContain('×10 2%');
  }, 30_000);
});
