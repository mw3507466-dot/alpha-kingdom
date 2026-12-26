import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../src/lib/i18n';
import Admin from '../../src/pages/Admin';
import { registerLocal } from '../../src/lib/localAccounts';
import { loadProgress } from '../../src/lib/progress';
import { isBackendDown } from '../../src/lib/errors';
import {
  activeSanctionsCount,
  addLocalRankRequest,
  addLocalReport,
  adjustLocalBalance,
  isoWeekPeriod,
  isGuildArchived,
  localAudit,
  localContacts,
  localKickRequests,
  localRankFor,
  localRankRequests,
  localReports,
  memberAdminFor,
  parseAmountInput,
  payAllLocalSalaries,
  payLocalSalary,
  requestKickLocal,
  reviewLocalKickRequest,
  reviewLocalRankRequest,
  sanctionLocalMember,
  saveLocalContact,
  setGuildArchived,
  setLocalMemberSalary,
  setLocalMemberTitle,
  setLocalReportStatus,
  unbanLocalMember,
  validWhatsappLink,
  warnLocalMember,
} from '../../src/lib/localAdmin';

// President tools while the kingdom tables are missing: everything the
// panel does must stick on this device instead of erroring out.
vi.mock('../../src/features/auth/AuthContext', () => ({
  useAuth: () => ({
    can: () => true,
    isPresident: true,
    isAdmin: true,
    profile: { username: 'الرئيس' },
    roleKeys: ['president'],
    refresh: async () => undefined,
  }),
}));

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

beforeEach(() => localStorage.clear());

async function member(username = 'عضو المملكة') {
  return registerLocal({
    username,
    email: '',
    nickname: '',
    guildSlug: 'zero',
    language: 'ar',
    password: 'secret-pass',
  });
}

describe('local president tools', () => {
  it('warn, money, title and salary stick, and salary pays once per week', async () => {
    const account = await member();

    warnLocalMember(account.username, 'مخالفة أولى', 'الرئيس');
    expect(memberAdminFor(account.username).warnings).toHaveLength(1);
    expect(() => warnLocalMember(account.username, '  ')).toThrow('reason_required');

    expect(loadProgress(account.id).balance).toBe(200);
    expect(adjustLocalBalance(account.username, 50, 'الرئيس')).toBe(250);
    expect(() => adjustLocalBalance(account.username, -999)).toThrow('insufficient_funds');
    expect(loadProgress(account.id).balance).toBe(250);

    setLocalMemberTitle(account.username, 'حارس المملكة');
    expect(memberAdminFor(account.username).title).toBe('حارس المملكة');
    expect(loadProgress(account.id).title).toBe('حارس المملكة');
    setLocalMemberTitle(account.username, '');
    expect(memberAdminFor(account.username).title).toBe('');

    expect(() => payLocalSalary(account.username)).toThrow('no_salary');
    setLocalMemberSalary(account.username, 30);
    expect(payLocalSalary(account.username, 'الرئيس', '2026-W52')).toBe(30);
    expect(loadProgress(account.id).balance).toBe(280);
    expect(() => payLocalSalary(account.username, 'الرئيس', '2026-W52')).toThrow('salary_not_due');
    // Paying everyone again in the same week pays nobody, honestly.
    expect(payAllLocalSalaries('الرئيس', '2026-W52')).toBe(0);
    expect(payAllLocalSalaries('الرئيس', '2027-W01')).toBe(1);
    expect(loadProgress(account.id).balance).toBe(310);

    expect(localAudit().map((a) => a.action)).toContain('warn');
    expect(localAudit().map((a) => a.action)).toContain('pay_salary');
  });

  it('mute, temp ban, kick and unban update the member status', async () => {
    const account = await member();
    sanctionLocalMember(account.username, 'mute', 'إزعاج');
    expect(memberAdminFor(account.username).status).toBe('muted');
    expect(activeSanctionsCount()).toBe(1);

    sanctionLocalMember(account.username, 'temporary', 'تكرار');
    expect(memberAdminFor(account.username).status).toBe('banned');
    expect(memberAdminFor(account.username).bannedUntil).toBeTruthy();

    unbanLocalMember(account.username);
    expect(memberAdminFor(account.username).status).toBe('active');
    expect(activeSanctionsCount()).toBe(0);

    const request = requestKickLocal(account.username, 'مخالفات كثيرة', 'أدمن الفرع');
    expect(() => requestKickLocal(account.username, 'مرة أخرى')).toThrow('kick_request_pending');
    expect(() => reviewLocalKickRequest(request.id, false, '')).toThrow('reason_required');
    reviewLocalKickRequest(request.id, true, '', 'الرئيس');
    expect(localKickRequests()[0].status).toBe('approved');
    expect(memberAdminFor(account.username).status).toBe('kicked');
  });

  it('rank requests block duplicates and approval sets the rank', async () => {
    const account = await member();
    const request = addLocalRankRequest(account.username, 'local-rank-4', 'أستحق الترقية');
    expect(() => addLocalRankRequest(account.username, 'local-rank-5', 'طلب آخر')).toThrow(
      'request_pending',
    );
    expect(() => reviewLocalRankRequest(request.id, false, '')).toThrow('reason_required');
    reviewLocalRankRequest(request.id, true, 'مبروك', 'الرئيس');
    expect(localRankRequests()[0].status).toBe('approved');
    expect(localRankFor(account.username)?.level).toBe(4);
    expect(() => reviewLocalRankRequest(request.id, true)).toThrow('request_not_pending');
  });

  it('old rank-request rows without id or status can still be reviewed', async () => {
    const account = await member();
    localStorage.setItem(
      'ak-rank-requests',
      JSON.stringify([
        {
          username: account.username,
          rank: 'local-rank-2',
          reason: 'قديم',
          at: '2026-12-20T10:00:00.000Z',
        },
      ]),
    );
    const [request] = localRankRequests();
    expect(request.status).toBe('pending');
    reviewLocalRankRequest(request.id, false, 'لسه بدري', 'الرئيس');
    expect(localRankRequests()[0].status).toBe('rejected');
    expect(localRankRequests()[0].note).toBe('لسه بدري');
  });

  it('reports and contacts are kept locally with status changes', () => {
    const report = addLocalReport({
      reporter: 'الرئيس',
      reported: 'عضو المملكة',
      category: 'spam',
      description: 'رسائل مزعجة متكررة في الفرع',
    });
    expect(localReports()).toHaveLength(1);
    setLocalReportStatus(report.id, 'under_review', 'الرئيس');
    expect(localReports()[0].status).toBe('under_review');

    expect(localContacts()).toEqual([]);
    const contact = saveLocalContact({
      label_ar: 'الدعم',
      label_en: 'Support',
      value: '01000000000',
      url: 'https://wa.me/201000000000',
    });
    expect(localContacts()).toHaveLength(1);
    saveLocalContact({ ...contact, value: '01111111111' });
    expect(localContacts()).toHaveLength(1);
    expect(localContacts()[0].value).toBe('01111111111');
    expect(() => saveLocalContact({ label_ar: 'x', url: 'http://example.com' })).toThrow(
      'invalid_url',
    );
  });

  it('archive flag, amount and WhatsApp validation helpers', () => {
    expect(isGuildArchived('zero')).toBe(false);
    setGuildArchived('zero', true, 'الرئيس');
    expect(isGuildArchived('zero')).toBe(true);
    setGuildArchived('zero', false, 'الرئيس');
    expect(isGuildArchived('zero')).toBe(false);

    expect(parseAmountInput('50')).toBe(50);
    expect(parseAmountInput('0')).toBeNull();
    expect(parseAmountInput('0', true)).toBe(0);
    expect(parseAmountInput('10.5')).toBeNull();
    expect(parseAmountInput('-5')).toBeNull();
    expect(parseAmountInput('1e3')).toBeNull();
    expect(parseAmountInput('9999999')).toBeNull();
    expect(parseAmountInput('')).toBeNull();

    expect(validWhatsappLink('')).toBe(true);
    expect(validWhatsappLink(' https://chat.whatsapp.com/AbCdEf ')).toBe(true);
    expect(validWhatsappLink('https://wa.me/201000000000')).toBe(true);
    expect(validWhatsappLink('https://example.com/group')).toBe(false);
    expect(validWhatsappLink('chat.whatsapp.com/AbCdEf')).toBe(false);

    expect(isoWeekPeriod(new Date(2026, 11, 24))).toBe('2026-W52');
    expect(isBackendDown(new Error("Could not find the table 'x' in the schema cache"))).toBe(true);
    // Supabase returns a plain object, not an Error instance.
    expect(
      isBackendDown({
        code: 'PGRST205',
        message: "Could not find the table 'public.guilds' in the schema cache",
      }),
    ).toBe(true);
    expect(isBackendDown({ code: '42501', message: 'permission denied' })).toBe(false);
    expect(isBackendDown(new Error('PGRST205'))).toBe(true);
    expect(isBackendDown(new Error('Failed to fetch'))).toBe(true);
    expect(isBackendDown(new Error('insufficient_funds'))).toBe(false);
  });

  it('president tools in the panel warn and pay a local member', async () => {
    const account = await member();
    render(<Admin />);

    const nameInputs = await screen.findAllByLabelText('اسم مستخدم العضو');
    fireEvent.change(nameInputs[0], { target: { value: account.username } });
    fireEvent.change(screen.getByLabelText('السبب'), { target: { value: 'تنبيه أخير' } });
    fireEvent.click(screen.getByRole('button', { name: 'إعطاء إنذار' }));
    await waitFor(() => expect(memberAdminFor(account.username).warnings).toHaveLength(1));
    expect(await screen.findByText('تم التنفيذ.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('المبلغ'), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'إضافة' }));
    await waitFor(() => expect(loadProgress(account.id).balance).toBe(225));
  });
});
