import { describe, expect, it } from 'vitest';
import { guildOptions } from '../../src/lib/guilds';
import { assistantAnswer } from '../../src/lib/assistant';
import type { Guild } from '../../src/types/models';

const guild = (slug: string, is_archived = false): Guild => ({
  id: slug,
  slug,
  name: slug,
  description_ar: '',
  description_en: '',
  logo_url: null,
  is_archived,
});

describe('full review fixes', () => {
  it('never lists the programmers section or archived branches', () => {
    const slugs = guildOptions([guild('programmers'), guild('old', true), guild('zero')]).map(
      (g) => g.slug,
    );
    expect(slugs).not.toContain('programmers');
    expect(slugs).not.toContain('old');
    expect(slugs).toHaveLength(6);
  });

  it('answers about the programmers menu, not a seventh branch', () => {
    expect(assistantAnswer('مين المبرمجين؟', 'ar')).toContain('القايمة اللي فوق');
    expect(assistantAnswer('who are the programmers?', 'en')).toContain('top menu');
    expect(assistantAnswer('what can you do?', 'en')).toContain('six branches');
  });
});
