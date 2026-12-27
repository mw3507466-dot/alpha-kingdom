import { describe, expect, it } from 'vitest';
import { isTopSeat, permissionsFor, roleLevel, topRoleName } from '../../src/lib/roles';
import { assistantAnswer } from '../../src/lib/assistant';
import { periodKey } from '../../src/lib/rewards';

describe('hierarchy', () => {
  it('orders the five official seats, president as founder alias', () => {
    expect(roleLevel(['founder'])).toBe(0);
    expect(roleLevel(['president'])).toBe(0);
    expect(roleLevel(['vice_founder'])).toBe(1);
    expect(roleLevel(['emperor'])).toBe(2);
    expect(roleLevel(['vice_emperor'])).toBe(3);
    expect(roleLevel([], true)).toBe(4);
    expect(roleLevel([])).toBe(1000);
  });
  it('gives every seat its permissions', () => {
    expect(permissionsFor(['vice_founder'])).toContain('settings.manage');
    expect(permissionsFor(['emperor'])).toContain('members.kick_request');
    expect(permissionsFor(['emperor'])).not.toContain('settings.manage');
    expect(permissionsFor(['vice_emperor'])).toContain('announcements.publish');
    expect(permissionsFor([], true)).toContain('members.warn');
    expect(permissionsFor([])).toEqual([]);
  });
  it('top four seats hold president tools', () => {
    for (const key of ['founder', 'vice_founder', 'emperor', 'vice_emperor', 'president'])
      expect(isTopSeat([key])).toBe(true);
    expect(isTopSeat(['admin'])).toBe(false);
    expect(topRoleName(['emperor'], 'ar')).toContain('الإمبراطور');
    expect(topRoleName(['founder'], 'ar')).toContain('الرئيس');
    expect(permissionsFor(['founder'])).toEqual(
      expect.arrayContaining(['wallets.adjust', 'settings.manage', 'audit.view']),
    );
  });
});

describe('kingdom assistant', () => {
  it('answers from kingdom data', () => {
    expect(assistantAnswer('إيه أقسام المملكة؟', 'ar')).toContain('ZERO');
    expect(assistantAnswer('مين الإمبراطور؟', 'ar')).toContain('الرئيس');
    expect(assistantAnswer('how do I earn points?', 'en')).toContain('blackjack');
    expect(assistantAnswer('الألعاب فيها نرد؟', 'ar')).not.toContain('نرد');
    expect(assistantAnswer('المرتب بيتصرف امتى؟', 'ar')).toContain('10 أيام');
    expect(assistantAnswer('إيه سؤال اليوم؟', 'ar')).toContain('50 نقطة');
    expect(assistantAnswer('ازاي أعمل بلاغ؟', 'ar')).toContain('للأدمن بس');
    expect(assistantAnswer('اغير اليوزر ازاي؟', 'ar')).toContain('يتحجز');
  });
});

describe('reward periods', () => {
  it('daily and weekly keys differ', () => {
    const now = new Date('2026-12-24T10:00:00Z');
    expect(periodKey('daily', now)).toBe('2026-12-24');
    expect(periodKey('weekly', now)).toMatch(/^w-/);
  });
});
