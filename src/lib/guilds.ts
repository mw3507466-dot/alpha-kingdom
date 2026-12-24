import type { Guild } from '../types/models';

// The six official branches, in the order they are shown everywhere.
export const OFFICIAL_GUILDS = [
  { slug: 'zero', name: 'ZERO' },
  { slug: 'king', name: 'KING' },
  { slug: 'fire', name: 'FIRE' },
  { slug: 'eclipse', name: 'ECLIPSE' },
  { slug: 'stellar', name: 'STELLAR' },
  { slug: 'nova', name: 'NOVA' },
] as const;

const officialNames = new Set<string>(OFFICIAL_GUILDS.map((g) => g.name));

// Official branches are written the same way as the group names, e.g. 『 A.L.F. ♛ ZERO 』.
export const guildDisplayName = (name: string | null | undefined) =>
  name && officialNames.has(name.toUpperCase())
    ? `『 A.L.F. ♛ ${name.toUpperCase()} 』`
    : (name ?? '');

// Egypt and Morocco flags shown next to every official branch name.
export const GUILD_FLAGS = '🇲🇦 🇪🇬';

export const sortGuilds = <T extends { slug: string; name: string }>(list: T[]): T[] =>
  [...list].sort((a, b) => {
    const ia = OFFICIAL_GUILDS.findIndex((g) => g.slug === a.slug);
    const ib = OFFICIAL_GUILDS.findIndex((g) => g.slug === b.slug);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.name.localeCompare(b.name);
  });

export const officialGuildName = (slug: string | null | undefined) =>
  OFFICIAL_GUILDS.find((g) => g.slug === slug)?.name ?? '';

// Options for the register form: the six official branches are always there, even
// when the guilds table is empty or the query fails. A branch that already exists
// in the database keeps its real id; the rest carry an "official-<slug>" id and
// the choice is saved in the account metadata until the branch is created.
export const guildOptions = (fromDb: Guild[] | null | undefined): Guild[] => {
  const db = fromDb ?? [];
  const official = OFFICIAL_GUILDS.map(
    (g) => db.find((d) => d.slug === g.slug) ?? officialGuildCards().find((c) => c.slug === g.slug)!,
  );
  const extra = db.filter((d) => !OFFICIAL_GUILDS.some((g) => g.slug === d.slug));
  return [...official, ...sortGuilds(extra)];
};

// Shown until the database seed runs, so the branches are never missing from the site.
export const officialGuildCards = (): Guild[] =>
  OFFICIAL_GUILDS.map((g) => ({
    id: `official-${g.slug}`,
    slug: g.slug,
    name: g.name,
    description_ar: 'مملكة العظمة — أحد أقسام A.L.F. الرسمية.',
    description_en: 'Kingdom of Greatness — an official A.L.F. guild.',
    logo_url: null,
    is_archived: false,
  }));
