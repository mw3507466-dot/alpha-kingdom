import { beforeEach, describe, expect, it } from 'vitest';
import {
  LOCAL_FAQ,
  listLedger,
  listLocalNews,
  listLocalNotifications,
  markAllLocalRead,
  markLocalRead,
  mergeNews,
  notifyLocal,
  parseAmount,
  patchLocalNews,
  publishLocalNews,
  readLocalContacts,
  searchLocalFaq,
  stampToday,
  stampedToday,
  transferLocal,
  unreadLocalCount,
} from '../../src/lib/localContent';
import {
  localAccounts,
  loginLocal,
  promoteIfPresident,
  registerLocal,
  resetLocalPassword,
  updateLastSeen,
  updateLocalAccount,
} from '../../src/lib/localAccounts';
import { loadProgress, saveProgress } from '../../src/lib/progress';
import { eventWeek, periodKey } from '../../src/lib/rewards';

const join = (username: string, password = 'kingdom-pass') =>
  registerLocal({ username, email: '', nickname: '', guildSlug: 'zero', language: 'ar', password });

describe('on-device announcements', () => {
  beforeEach(() => localStorage.clear());

  it('publishes, lists, searches, pins and archives without a database', () => {
    const first = publishLocalNews('بطولة الجمعة', 'استعدوا يا أبطال');
    publishLocalNews('اجتماع الأدمن', 'يوم السبت');
    expect(listLocalNews()).toHaveLength(2);
    expect(listLocalNews('بطولة').map((a) => a.id)).toEqual([first.id]);
    patchLocalNews(first.id, { is_pinned: true });
    expect(listLocalNews()[0].id).toBe(first.id);
    patchLocalNews(first.id, { status: 'archived' });
    expect(listLocalNews().map((a) => a.title)).toEqual(['اجتماع الأدمن']);
  });

  it('lets database rows win over a local copy of the same announcement', () => {
    const local = publishLocalNews('خبر', 'نص الخبر');
    const merged = mergeNews([{ ...local, id: 'db-1' }], listLocalNews());
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe('db-1');
  });
});

describe('on-device notifications', () => {
  beforeEach(() => localStorage.clear());

  it('raises, counts and marks read, per member when addressed', () => {
    notifyLocal('news_published', { title: 'خبر' });
    notifyLocal('transfer_received', { amount: 20, from: 'محمد' }, 'user-2');
    expect(unreadLocalCount('user-1')).toBe(1);
    expect(unreadLocalCount('user-2')).toBe(2);
    const mine = listLocalNotifications('user-1');
    markLocalRead(mine[0].id);
    expect(unreadLocalCount('user-1')).toBe(0);
    markAllLocalRead('user-2');
    expect(unreadLocalCount('user-2')).toBe(0);
  });
});

describe('support contacts from the admin panel store', () => {
  beforeEach(() => localStorage.clear());

  it('reads the ak-contacts shape in sort order', () => {
    localStorage.setItem(
      'ak-contacts',
      JSON.stringify([
        {
          id: 'b',
          label_ar: 'واتساب',
          label_en: 'WhatsApp',
          value: '0100',
          url: null,
          sort_order: 2,
        },
        {
          id: 'a',
          label_ar: 'الإدارة',
          label_en: 'Admins',
          value: '@alpha',
          url: 'https://example.com',
          sort_order: 1,
        },
        { id: 'x', label_ar: '', label_en: '', value: '  ', url: null, sort_order: 0 },
      ]),
    );
    expect(readLocalContacts().map((c) => c.id)).toEqual(['a', 'b']);
  });
});

describe('wallet transfers between on-device accounts', () => {
  beforeEach(() => localStorage.clear());

  it('moves points, writes both ledger lines and notifies the recipient', async () => {
    const sender = await join('محمد');
    const recipient = await join('حوده');
    saveProgress(sender.id, { ...loadProgress(sender.id), balance: 100 });
    saveProgress(recipient.id, { ...loadProgress(recipient.id), balance: 30 });

    const result = transferLocal(sender.id, sender.username, 'حوده', 25);
    expect(result.balance).toBe(75);
    expect(loadProgress(sender.id).balance).toBe(75);
    expect(loadProgress(recipient.id).balance).toBe(55);
    expect(listLedger(sender.id)[0]).toMatchObject({
      amount: -25,
      kind: 'transfer_out',
      other: 'حوده',
    });
    expect(listLedger(recipient.id)[0]).toMatchObject({
      amount: 25,
      kind: 'transfer_in',
      other: 'محمد',
    });
    expect(listLocalNotifications(recipient.id)[0].type).toBe('transfer_received');
  });

  it('refuses self, unknown, fractional and over-balance transfers', async () => {
    const sender = await join('محمد');
    await join('حوده');
    saveProgress(sender.id, { ...loadProgress(sender.id), balance: 40 });
    expect(() => transferLocal(sender.id, 'محمد', 'محمد', 5)).toThrow('self_transfer');
    expect(() => transferLocal(sender.id, 'محمد', 'غريب', 5)).toThrow('recipient_not_found');
    expect(() => transferLocal(sender.id, 'محمد', 'حوده', 2.5)).toThrow('invalid_amount');
    expect(() => transferLocal(sender.id, 'محمد', 'حوده', 41)).toThrow('insufficient_funds');
    expect(loadProgress(sender.id).balance).toBe(40);
    expect(listLedger(sender.id)).toHaveLength(0);
  });

  it('reads Arabic-Indic digits as the same amount', () => {
    expect(parseAmount('٢٥')).toBe(25);
    expect(parseAmount('۱۰۰')).toBe(100);
    expect(parseAmount(' 1,000 ')).toBe(1000);
  });
});

describe('on-device password reset', () => {
  beforeEach(() => localStorage.clear());

  it('needs the current password, then the new one signs in', async () => {
    await join('محمد', 'old-password');
    await expect(resetLocalPassword('محمد', 'wrong-password', 'new-password')).rejects.toThrow(
      'invalid_credentials',
    );
    await expect(resetLocalPassword('غريب', 'old-password', 'new-password')).rejects.toThrow(
      'local_user_not_found',
    );
    await resetLocalPassword('محمد', 'old-password', 'new-password');
    await expect(loginLocal('محمد', 'old-password')).rejects.toThrow('invalid_credentials');
    const back = await loginLocal('محمد', 'new-password');
    expect(back.username).toBe('محمد');
  });

  it('keeps avatar and last-seen on the public account view', async () => {
    const account = await join('محمد');
    expect(account.avatar).toBe('');
    updateLocalAccount(account.id, { avatar: 'data:image/jpeg;base64,abc' });
    const touched = updateLastSeen(account.id);
    expect(touched?.avatar).toBe('data:image/jpeg;base64,abc');
    expect(localAccounts()[0].lastSeen).toBe(touched?.lastSeen);
  });

  it('does not promote a member for an ordinary password', async () => {
    const account = await join('محمد');
    const same = await promoteIfPresident(account, 'kingdom-pass');
    expect(same.president).toBe(false);
  });
});

describe('bundled help answers', () => {
  it('covers the main topics in both languages', () => {
    expect(LOCAL_FAQ.length).toBeGreaterThanOrEqual(8);
    for (const a of LOCAL_FAQ) {
      expect(a.question_ar).not.toBe('');
      expect(a.answer_ar).not.toBe('');
      expect(a.question_en).not.toBe('');
      expect(a.answer_en).not.toBe('');
    }
  });

  it('finds answers by Arabic and English words', () => {
    expect(searchLocalFaq('تحويل نقاط', 'ar').map((a) => a.id)).toContain('local-faq-wallet');
    expect(searchLocalFaq('forgot password', 'en').map((a) => a.id)).toContain('local-faq-account');
    expect(searchLocalFaq('حاجة مش موجودة خالص', 'ar')).toEqual([]);
  });
});

describe('task periods and stamps', () => {
  beforeEach(() => localStorage.clear());

  it('turns over on Cairo time, weekly from Monday', () => {
    // 22:30 UTC on 1 Jan is already 2 Jan in Cairo (UTC+2 in winter).
    const late = new Date('2026-01-01T22:30:00Z');
    expect(periodKey('daily', late)).toBe('2026-01-02');
    // 2 Jan 2026 is a Friday; its week starts Monday 29 Dec 2025.
    expect(periodKey('weekly', late)).toBe('w-2025-12-29');
    expect(eventWeek(late)).toEqual({ from: '2025-12-29', to: '2026-01-04' });
  });

  it('stamps today per member and kind', () => {
    expect(stampedToday('user-1', 'read_news')).toBe(false);
    stampToday('user-1', 'read_news');
    expect(stampedToday('user-1', 'read_news')).toBe(true);
    expect(stampedToday('user-2', 'read_news')).toBe(false);
  });
});
