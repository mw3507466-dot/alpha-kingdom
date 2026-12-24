import { describe, expect, it } from 'vitest';
import { highlightSegments, normalizeText, sanitizeSearch } from '../../src/utils/text';
import { fmtNumber } from '../../src/lib/format';

describe('normalizeText', () => {
  it('unifies alef variants, ya/alef maqsura, ta marbuta and strips diacritics', () => {
    expect(normalizeText('إدارة')).toBe(normalizeText('ادارة'));
    expect(normalizeText('مَكتَبَة')).toBe(normalizeText('مكتبه'));
    expect(normalizeText('على')).toBe(normalizeText('علي'));
  });
});
describe('highlightSegments', () => {
  it('marks matching terms case-insensitively', () => {
    const segs = highlightSegments('Transfer funds', 'FUNDS');
    expect(segs.filter(([, m]) => m).map(([s]) => s)).toEqual(['funds']);
  });
  it('returns plain text for empty queries', () => {
    expect(highlightSegments('abc', ' ')).toEqual([['abc', false]]);
  });
});
describe('sanitizeSearch', () => {
  it('removes characters that could alter PostgREST filter syntax', () => {
    expect(sanitizeSearch('a,b%(c)')).not.toMatch(/[,%()]/);
  });
});
describe('fmtNumber', () => {
  it('uses Latin digits for Arabic', () => {
    expect(fmtNumber(1234, 'ar')).toMatch(/^1.?234$/);
  });
});
