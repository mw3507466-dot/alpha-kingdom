import { describe, expect, it } from 'vitest';
import en from '../../src/locales/en/common.json';
import ar from '../../src/locales/ar/common.json';

const flat = (o: Record<string, unknown>, p = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v ? flat(v as Record<string, unknown>, `${p}${k}.`) : [`${p}${k}`],
  );

describe('locales', () => {
  it('Arabic and English have identical keys', () => {
    expect(flat(ar).sort()).toEqual(flat(en).sort());
  });
});
