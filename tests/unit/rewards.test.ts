import { describe, expect, it } from 'vitest';
import { TASKS, taskDestination } from '../../src/lib/rewards';

const byKey = (key: string) => TASKS.find((task) => task.key === key)!;

describe('task destinations', () => {
  it('sends each task to the page where it is done', () => {
    expect(taskDestination(byKey('play_game'))).toBe('/games');
    expect(taskDestination(byKey('win_3'))).toBe('/games');
    expect(taskDestination(byKey('read_news'))).toBe('/news');
    expect(taskDestination(byKey('transfer'))).toBe('/wallet');
  });

  it('opens the member own branch, or the branches list without one', () => {
    expect(taskDestination(byKey('visit_branch'), 'zero')).toBe('/guilds/zero');
    expect(taskDestination(byKey('visit_branch'), null)).toBe('/guilds');
    expect(taskDestination(byKey('visit_branch'))).toBe('/guilds');
  });
});
