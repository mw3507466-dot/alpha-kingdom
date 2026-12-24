import { describe, expect, it } from 'vitest';
import { isValidUsername, normalizeUsername } from '../../src/lib/username';

describe('isValidUsername', () => {
  it('accepts Arabic names', () => {
    expect(isValidUsername('محمد')).toBe(true);
    expect(isValidUsername('امبراطور سيتما')).toBe(true);
  });
  it('accepts English names with spaces and symbols people use', () => {
    expect(isValidUsername('Felo Roshdy')).toBe(true);
    expect(isValidUsername('mohamed_99')).toBe(true);
    expect(isValidUsername('a.b-c')).toBe(true);
  });
  it('accepts decorated group names, emoji and flags', () => {
    expect(isValidUsername('『 A.L.F. ♛ ZERO 』')).toBe(true);
    expect(isValidUsername('🇲🇦 『 A.L.F. ♛ ZERO 』 🇪🇬')).toBe(true);
    expect(isValidUsername('محمد 👑🔥')).toBe(true);
    expect(isValidUsername('«Felo Roshdy»•')).toBe(true);
  });
  it('rejects empty, one character, control characters and very long names', () => {
    expect(isValidUsername('')).toBe(false);
    expect(isValidUsername('   ')).toBe(false);
    expect(isValidUsername('م')).toBe(false);
    expect(isValidUsername('a'.repeat(41))).toBe(false);
    expect(isValidUsername('محمد\u0007')).toBe(false);
  });
  it('normalizes extra spaces', () => {
    expect(normalizeUsername('  محمد   علي ')).toBe('محمد علي');
  });
});
