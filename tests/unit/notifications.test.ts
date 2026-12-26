import { describe, expect, it } from 'vitest';
import { notificationText } from '../../src/lib/notifications';

const translate = (key: string, params: Record<string, string | number>) =>
  key === 'notifications.types.transfer_received'
    ? `استلمت ${params.amount ?? '{{amount}}'} من ${params.from ?? '{{from}}'}.`
    : key === 'notifications.types.unknown'
      ? 'لديك إشعار جديد.'
      : null;

describe('notification text', () => {
  it('shows the message carried by the row', () => {
    expect(notificationText('announcement', { message: 'اجتماع بكرة' }, translate))
      .toBe('لديك إشعار جديد. اجتماع بكرة');
  });

  it('reads params stored as text', () => {
    expect(notificationText('transfer_received', '{"amount":50,"from":"كيان"}', translate))
      .toBe('استلمت 50 من كيان.');
  });

  it('never leaves placeholders or blank text', () => {
    expect(notificationText('transfer_received', null, translate)).toBe('استلمت من.');
    expect(notificationText('mystery', undefined, translate)).toBe('لديك إشعار جديد.');
  });
});
