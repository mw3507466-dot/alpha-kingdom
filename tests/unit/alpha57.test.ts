import { describe, expect, it } from 'vitest';
import { HIERARCHY, topRoleName } from '../../src/lib/roles';
import { POSITION_GROUPS, holdersByTitle, programmerRows, type LeaderRow } from '../../src/lib/hierarchy';
import { LOCAL_RANKS, displayRankName, rankOptions, roleOptions } from '../../src/lib/localAdmin';
import { mathReward, sequenceReward, typingReward } from '../../src/lib/skillGames';
import ar from '../../src/locales/ar/common.json';

const row = (role_key: string, username: string): LeaderRow => ({
  role_key, name_ar: '', name_en: '', level: 0,
  user_id: `id-${username}`, username, anime_nickname: username, contact: null,
});

describe('ranks and leadership', () => {
  it('has no president anywhere and programmers sit last', () => {
    const names = HIERARCHY.map((h) => h.name_ar).join(' ');
    expect(names).not.toContain('رئيس');
    expect(names).not.toContain('أمير القسم');
    expect(HIERARCHY.at(-1)?.name_ar).toBe('المبرمجين');
    expect(HIERARCHY[0].name_ar).toBe('المؤسس');
    expect(HIERARCHY[1].name_ar).toBe('نائب المؤسس');
  });
  it('groups are sovereignty, gorosei, royal with every title', () => {
    expect(POSITION_GROUPS.map((g) => g.positions.length)).toEqual([8, 8, 4]);
    expect(POSITION_GROUPS[0].positions.at(-1)?.name_ar).toBe('نواب الماركيز');
  });
  it('ladder stops at admiral even if the database still has higher rows', () => {
    const db = [...LOCAL_RANKS,
      { id: 'x9', level: 9, name_ar: 'الإمبراطور', name_en: 'Emperor' },
      { id: 'x10', level: 10, name_ar: 'رئيس', name_en: 'President' }];
    expect(rankOptions(db).map((r) => r.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it('appointed holder shows beside the same title, programmers apart', () => {
    const rows = [row('kingdom_founder', 'goku'), row('emperor', 'saitama'),
      row('founder', 'sherlock'), row('vice_founder', 'kayan'), row('emperor', 'saitama')];
    const byTitle = holdersByTitle(rows);
    expect(byTitle.get('founder')?.map((r) => r.username)).toEqual(['goku']);
    expect(byTitle.get('emperor')).toHaveLength(1);
    expect(programmerRows(rows).map((r) => r.username)).toEqual(['sherlock', 'kayan']);
  });
  it('programmers cannot be granted and keep their label', () => {
    expect(roleOptions([]).map((r) => r.key)).not.toContain('founder');
    expect(topRoleName(['vice_founder'], 'ar')).toContain('المبرمجين');
  });
});

describe('new skill games pay for skill, not luck', () => {
  it('wrong answers and typos cost', () => {
    expect(mathReward(10, 0, 45)).toBeGreaterThan(mathReward(10, 5, 45));
    expect(mathReward(0, 10, 45)).toBe(0);
    expect(sequenceReward(6, 0)).toBeGreaterThan(sequenceReward(6, 3));
    expect(typingReward(10, 0, 30)).toBeGreaterThan(typingReward(10, 20, 30));
    expect(mathReward(99, 0, 10)).toBeLessThanOrEqual(60);
  });
});

describe('support warning', () => {
  it('says warning or permanent ban, not may', () => {
    expect(ar.support.warning).toContain('هتاخد إنذار أو طرد مؤبد');
    expect(ar.support.warning).not.toContain('ممكن تاخد');
    expect(JSON.stringify(ar)).not.toContain('منصة الإعلانات');
  });
});

describe('old president rows never reach the screen', () => {
  it('shows programmers instead of president and member instead of level one', () => {
    expect(
      displayRankName({ id: 'x', level: 10, name_ar: 'الرئيس', name_en: 'President' }, 'ar'),
    ).toBe('المبرمجين');
    expect(displayRankName({ id: 'y', level: 1, name_ar: 'مشرف متدرب', name_en: 'Trainee' }, 'ar')).toBe(
      'عضو',
    );
    expect(displayRankName(null, 'ar')).toBe('');
  });
  it('admin seat list carries every kingdom seat', () => {
    const keys = roleOptions([]).map((r) => r.key);
    for (const key of [
      'kingdom_founder', 'vice_kingdom_founder', 'emperor', 'vice_emperor', 'lord',
      'vice_lord', 'marquis', 'vice_marquis', 'gorosei', 'dream_lord', 'vice_gorosei',
      'count', 'vice_counts', 'yonko', 'quincy', 'sinoso', 'king', 'vice_kings',
      'princes', 'vice_princes',
    ])
      expect(keys).toContain(key);
  });
});
