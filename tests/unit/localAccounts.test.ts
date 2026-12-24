import { beforeEach, describe, expect, it } from 'vitest';
import {
  currentLocalAccount,
  endLocalSession,
  localAccounts,
  loginLocal,
  registerLocal,
} from '../../src/lib/localAccounts';

const join = (username: string, password = 'kingdom-pass') =>
  registerLocal({
    username,
    email: '',
    nickname: '',
    guildSlug: 'zero',
    language: 'ar',
    password,
  });

describe('on-device accounts', () => {
  beforeEach(() => localStorage.clear());

  it('registers, keeps the session and never stores the password as written', async () => {
    const account = await join('محمد');
    expect(account.guildSlug).toBe('zero');
    expect(currentLocalAccount()?.username).toBe('محمد');
    expect(localStorage.getItem('ak-local-accounts')).not.toContain('kingdom-pass');
    expect(localAccounts()).toHaveLength(1);
  });

  it('refuses a taken name and a wrong password', async () => {
    await join('ZERO KING');
    await expect(join('zero king')).rejects.toThrow('username_taken');
    endLocalSession();
    await expect(loginLocal('ZERO KING', 'wrong-pass')).rejects.toThrow('invalid_credentials');
    await expect(loginLocal('nobody', 'kingdom-pass')).rejects.toThrow('local_user_not_found');
    const back = await loginLocal('zero king', 'kingdom-pass');
    expect(back.username).toBe('ZERO KING');
    expect(currentLocalAccount()?.id).toBe(back.id);
  });
});
