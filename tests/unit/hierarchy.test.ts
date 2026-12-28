import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_POSITIONS,
  POSITION_GROUPS,
  holdersFor,
  positionByKey,
  setHolder,
  topPositionName,
} from '../../src/lib/hierarchy';

const db = vi.hoisted(() => ({
  profile: null as { username: string } | null,
  rpc: vi.fn(async () => ({ error: null })),
}));

vi.mock('../../src/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const chain: Record<string, unknown> = {};
      chain.select = () => chain;
      chain.eq = () => chain;
      chain.ilike = () => chain;
      chain.order = async () => ({
        data: db.profile
          ? [{ guild_slug: 'zero', position_key: 'founder', holder_name: db.profile.username }]
          : [],
        error: null,
      });
      chain.maybeSingle = async () =>
        table === 'profiles' ? { data: db.profile, error: null } : { data: null, error: null };
      return chain;
    },
    rpc: db.rpc,
  },
}));

describe('rank structure', () => {
  it('has the three groups from the group description', () => {
    expect(POSITION_GROUPS.map((g) => g.key)).toEqual([
      'sovereignty',
      'dreamland',
      'royal',
    ]);
    expect(ALL_POSITIONS.length).toBe(19);
  });

  it('ranks start empty in every branch', () => {
    const founder = positionByKey('founder')!;
    expect(holdersFor('zero', founder, {})).toEqual([]);
    expect(holdersFor('king', founder, {})).toEqual([]);
    const viceMarquis = positionByKey('vice_emperor')!;
    expect(viceMarquis.multi).toBe(true);
    expect(holdersFor('zero', viceMarquis, {})).toHaveLength(0);
  });

  it('database holders win, and an empty database seat stays open', () => {
    const emperor = positionByKey('emperor')!;
    const local = { zero: { emperor: ['محمد 👑'] } };
    const dbHolders = { zero: { emperor: ['ساياما 👑'] } };
    expect(holdersFor('zero', emperor, local, dbHolders)).toEqual(['ساياما 👑']);
    expect(holdersFor('zero', emperor, local, {})).toEqual([]);
  });
});

describe('assigning a kingdom position', () => {
  beforeEach(() => {
    db.profile = null;
    db.rpc.mockClear();
    localStorage.clear();
  });

  it('refuses a random name that is not a registered member', async () => {
    const founder = positionByKey('founder')!;
    await expect(setHolder('zero', founder, 'سسسس', false)).rejects.toThrow(
      'member_not_registered',
    );
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('assigns a registered member by their current username', async () => {
    db.profile = { username: 'شارلوك' };
    const founder = positionByKey('founder')!;
    const local = await setHolder('zero', founder, 'شارلوك', false);
    expect(local.zero.founder).toEqual(['شارلوك']);
    expect(db.rpc).toHaveBeenCalledWith(
      'set_guild_position',
      expect.objectContaining({ p_holder_name: 'شارلوك' }),
    );
  });

  it('shows the highest guild position on the member profile', () => {
    expect(
      topPositionName(
        [
          { guild_slug: 'zero', position_key: 'lord' },
          { guild_slug: 'zero', position_key: 'emperor' },
        ],
        'ar',
      ),
    ).toBe('الإمبراطور');
    expect(topPositionName([], 'ar')).toBe('');
  });
});
