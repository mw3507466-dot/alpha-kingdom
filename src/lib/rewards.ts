// Achievements, tasks, events and the shop catalogue (virtual points).
import { addDays, cairoDay, mondayOf } from './daily';
export interface Achievement {
  key: string;
  icon: string;
  ar: string;
  en: string;
  reward: number;
  titleAr?: string;
  titleEn?: string;
}
export const ACHIEVEMENTS: Achievement[] = [
  {
    key: 'first_game',
    icon: '🎰',
    ar: 'أول لعبة في الألعاب',
    en: 'First games play',
    reward: 20,
  },
  {
    key: 'big_win',
    icon: '💎',
    ar: 'كسبت ١٠٠ نقطة في مرة واحدة',
    en: 'Won 100 points at once',
    reward: 50,
    titleAr: 'المحظوظ',
    titleEn: 'The Lucky One',
  },
  { key: 'daily_3', icon: '🔥', ar: '٣ مهام يومية', en: '3 daily tasks', reward: 40 },
  { key: 'shopper', icon: '🛍️', ar: 'أول شراء من المتجر', en: 'First shop purchase', reward: 25 },
  {
    key: 'rich',
    icon: '👑',
    ar: 'رصيدك وصل ١٠٠٠ نقطة',
    en: 'Balance reached 1000 points',
    reward: 100,
    titleAr: 'الغني',
    titleEn: 'The Rich',
  },
];

export interface TaskItem {
  key: string;
  icon: string;
  ar: string;
  en: string;
  reward: number;
  period: 'daily' | 'weekly';
  // Where the «نفّذ» button takes the member to do the task.
  // visit_branch has none here: it depends on the member's own branch.
  to?: string;
}
export const TASKS: TaskItem[] = [
  {
    key: 'play_game',
    icon: '🎲',
    ar: 'العب لعبة واحدة في الألعاب',
    en: 'Play one game',
    reward: 15,
    period: 'daily',
    to: '/games',
  },
  {
    key: 'visit_branch',
    icon: '🏰',
    ar: 'ادخل صفحة قسمك',
    en: 'Visit your branch page',
    reward: 10,
    period: 'daily',
  },
  {
    key: 'read_news',
    icon: '📰',
    ar: 'اقرأ أخبار المملكة',
    en: 'Read the kingdom news',
    reward: 10,
    period: 'daily',
    to: '/news',
  },
  {
    key: 'win_3',
    icon: '🏆',
    ar: 'اكسب ٣ مرات في الألعاب',
    en: 'Win 3 games',
    reward: 60,
    period: 'weekly',
    to: '/games',
  },
  {
    key: 'transfer',
    icon: '💸',
    ar: 'حوّل نقاط لعضو',
    en: 'Send points to a member',
    reward: 30,
    period: 'weekly',
    to: '/wallet',
  },
];

export interface KingdomEvent {
  key: string;
  icon: string;
  ar: string;
  en: string;
  prize: number;
}
export const EVENTS: KingdomEvent[] = [
  {
    key: 'games_night',
    icon: '🎰',
    ar: 'ليلة الألعاب: أعلى ربح الليلة ياخد الجائزة',
    en: 'Games night: biggest win takes the prize',
    prize: 500,
  },
  {
    key: 'branch_race',
    icon: '🏁',
    ar: 'سباق الأقسام: القسم الأعلى نقاطًا يكسب',
    en: 'Branch race: the branch with most points wins',
    prize: 1000,
  },
  {
    key: 'kingdom_quiz',
    icon: '🧠',
    ar: 'مسابقة المملكة: أسئلة عن الأقسام والرتب',
    en: 'Kingdom quiz: branches and ranks',
    prize: 300,
  },
];

export interface ShopItem {
  key: string;
  icon: string;
  ar: string;
  en: string;
  price: number;
}
export const SHOP: ShopItem[] = [
  { key: 'warning_review', icon: '⚠️', ar: 'مراجعة البلاغ', en: 'Report review', price: 1000 },
  { key: 'title_change', icon: '🏷️', ar: 'تغيير اللقب', en: 'Title change', price: 500 },
  { key: 'guild_visit', icon: '🏰', ar: 'زيارة النقابة', en: 'Guild visit', price: 2400 },
  {
    key: 'high_rank_meeting',
    icon: '👑',
    ar: 'مقابلة رتبة عليا',
    en: 'High-rank meeting',
    price: 5000,
  },
];

// The page where a task is actually done. The branch task opens the
// member's own branch when we know it, otherwise the branches list.
export function taskDestination(task: TaskItem, guildSlug?: string | null): string {
  if (task.key === 'visit_branch') return guildSlug ? `/guilds/${guildSlug}` : '/guilds';
  return task.to ?? '/rewards';
}

// Task periods turn over on Cairo time, like the daily streak: a daily
// task resets at Cairo midnight and a weekly one on Monday.
export function periodKey(period: 'daily' | 'weekly', now = new Date()): string {
  const today = cairoDay(now);
  return period === 'daily' ? today : `w-${mondayOf(today)}`;
}

// The Monday-to-Sunday span the weekly events on show belong to.
export function eventWeek(now = new Date()): { from: string; to: string } {
  const from = mondayOf(cairoDay(now));
  return { from, to: addDays(from, 6) };
}
