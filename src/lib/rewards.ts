// Achievements, tasks, events and the shop catalogue (virtual points).
import { addDays, cairoDay, mondayOf } from './daily';
export interface Achievement { key: string; icon: string; ar: string; en: string; reward: number; titleAr?: string; titleEn?: string }
export const ACHIEVEMENTS: Achievement[] = [
  { key: 'first_game', icon: '🎰', ar: 'أول لعبة في الكازينو', en: 'First casino game', reward: 20 },
  { key: 'big_win', icon: '💎', ar: 'كسبت ١٠٠ نقطة في مرة واحدة', en: 'Won 100 points at once', reward: 50, titleAr: 'المحظوظ', titleEn: 'The Lucky One' },
  { key: 'daily_3', icon: '🔥', ar: '٣ مهام يومية', en: '3 daily tasks', reward: 40 },
  { key: 'shopper', icon: '🛍️', ar: 'أول شراء من المتجر', en: 'First shop purchase', reward: 25 },
  { key: 'rich', icon: '👑', ar: 'رصيدك وصل ١٠٠٠ نقطة', en: 'Balance reached 1000 points', reward: 100, titleAr: 'الغني', titleEn: 'The Rich' },
];

export interface TaskItem { key: string; icon: string; ar: string; en: string; reward: number; period: 'daily' | 'weekly' }
export const TASKS: TaskItem[] = [
  { key: 'play_game', icon: '🎲', ar: 'العب لعبة واحدة في الكازينو', en: 'Play one casino game', reward: 15, period: 'daily' },
  { key: 'visit_branch', icon: '🏰', ar: 'ادخل صفحة قسمك', en: 'Visit your branch page', reward: 10, period: 'daily' },
  { key: 'read_news', icon: '📰', ar: 'اقرأ أخبار المملكة', en: 'Read the kingdom news', reward: 10, period: 'daily' },
  { key: 'win_3', icon: '🏆', ar: 'اكسب ٣ مرات في الألعاب', en: 'Win 3 games', reward: 60, period: 'weekly' },
  { key: 'transfer', icon: '💸', ar: 'حوّل نقاط لعضو', en: 'Send points to a member', reward: 30, period: 'weekly' },
];

export interface KingdomEvent { key: string; icon: string; ar: string; en: string; prize: number }
export const EVENTS: KingdomEvent[] = [
  { key: 'casino_night', icon: '🎰', ar: 'ليلة الكازينو: أعلى ربح الليلة ياخد الجائزة', en: 'Casino night: biggest win takes the prize', prize: 500 },
  { key: 'branch_race', icon: '🏁', ar: 'سباق الأقسام: القسم الأعلى نقاطًا يكسب', en: 'Branch race: the branch with most points wins', prize: 1000 },
  { key: 'kingdom_quiz', icon: '🧠', ar: 'مسابقة المملكة: أسئلة عن الأقسام والرتب', en: 'Kingdom quiz: branches and ranks', prize: 300 },
];

export interface ShopItem { key: string; icon: string; ar: string; en: string; price: number; titleAr: string; titleEn: string }
export const SHOP: ShopItem[] = [
  { key: 'title_star', icon: '⭐', ar: 'لقب: نجم المملكة', en: 'Title: Kingdom Star', price: 150, titleAr: '⭐ نجم المملكة', titleEn: '⭐ Kingdom Star' },
  { key: 'title_shadow', icon: '🌑', ar: 'لقب: ظل الإمبراطور', en: 'Title: Emperor Shadow', price: 300, titleAr: '🌑 ظل الإمبراطور', titleEn: '🌑 Emperor Shadow' },
  { key: 'title_crown', icon: '👑', ar: 'لقب: صاحب التاج الذهبي', en: 'Title: Golden Crown', price: 750, titleAr: '👑 صاحب التاج الذهبي', titleEn: '👑 Golden Crown' },
  { key: 'frame_gold', icon: '🖼️', ar: 'زخرفة ذهبية للاسم', en: 'Golden name decoration', price: 200, titleAr: '✦ الذهبي ✦', titleEn: '✦ The Golden ✦' },
  { key: 'frame_fire', icon: '🔥', ar: 'زخرفة نارية للاسم', en: 'Fire name decoration', price: 250, titleAr: '🔥 الناري 🔥', titleEn: '🔥 The Fiery 🔥' },
  { key: 'vip_week', icon: '💎', ar: 'لقب VIP لمدة أسبوع', en: 'VIP title for a week', price: 500, titleAr: '💎 VIP', titleEn: '💎 VIP' },
];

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
