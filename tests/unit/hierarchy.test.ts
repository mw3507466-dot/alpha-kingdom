import { describe, expect, it } from 'vitest';
import { ALL_POSITIONS, POSITION_GROUPS, holdersFor, positionByKey } from '../../src/lib/hierarchy';

describe('rank structure', () => {
  it('has the six groups from the group description', () => {
    expect(POSITION_GROUPS.map((g) => g.key)).toEqual([
      'sovereignty', 'dreamland', 'royal', 'ducal', 'raftel', 'honor',
    ]);
    expect(ALL_POSITIONS.length).toBe(37);
  });

  it('zero starts with the named holders, other branches open', () => {
    const founder = positionByKey('founder')!;
    expect(holdersFor('zero', founder, {})).toEqual(['غوكو 🐉']);
    expect(holdersFor('king', founder, {})).toEqual([]);
    const viceMarquis = positionByKey('vice_marquis')!;
    expect(viceMarquis.multi).toBe(true);
    expect(holdersFor('zero', viceMarquis, {})).toHaveLength(2);
  });

  it('database holders win, and an empty database seat stays open', () => {
    const emperor = positionByKey('emperor')!;
    const local = { zero: { emperor: ['محمد 👑'] } };
    const db = { zero: { emperor: ['ساياما 👑'] } };
    expect(holdersFor('zero', emperor, local, db)).toEqual(['ساياما 👑']);
    expect(holdersFor('zero', emperor, local, {})).toEqual([]);
  });
});
