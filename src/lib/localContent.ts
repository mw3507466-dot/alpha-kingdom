import { localAccounts, nameKey } from './localAccounts';
import { loadProgress, saveProgress } from './progress';
import { cairoDay } from './daily';
import { normalizeText } from '../utils/text';
import type { Announcement, Contact, NotificationRow } from '../types/models';

// Content kept on this device while the kingdom database is not set up yet:
// announcements, notifications, support contacts (written by the admin
// panel), the wallet ledger and the bundled help answers. When a real
// database answers, its rows win and these stay as the on-device copy.

function readList<T>(key: string): T[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '[]') as T[];
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeList<T>(key: string, list: T[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    /* private mode: it lasts for this visit only */
  }
}

const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// ---- announcements -------------------------------------------------------

export interface LocalNews extends Announcement {
  author?: string;
}

const NEWS_KEY = 'ak-news';

const sortNews = (list: LocalNews[]) =>
  [...list].sort(
    (a, b) => Number(b.is_pinned) - Number(a.is_pinned) || b.created_at.localeCompare(a.created_at),
  );

export function listLocalNews(term = ''): LocalNews[] {
  const needle = normalizeText(term.trim());
  return sortNews(
    readList<LocalNews>(NEWS_KEY).filter(
      (a) =>
        a &&
        a.id &&
        a.status === 'published' &&
        (!needle || normalizeText(`${a.title} ${a.body}`).includes(needle)),
    ),
  );
}

export function publishLocalNews(title: string, body: string, author = ''): LocalNews {
  const item: LocalNews = {
    id: newId('local-news'),
    title: title.trim(),
    body: body.trim(),
    is_pinned: false,
    status: 'published',
    created_at: new Date().toISOString(),
    guild_id: null,
    author,
  };
  writeList(NEWS_KEY, [item, ...readList<LocalNews>(NEWS_KEY)]);
  return item;
}

export function patchLocalNews(
  id: string,
  values: Partial<Pick<LocalNews, 'is_pinned' | 'status'>>,
): LocalNews | null {
  const list = readList<LocalNews>(NEWS_KEY);
  const next = list.map((a) => (a.id === id ? { ...a, ...values } : a));
  writeList(NEWS_KEY, next);
  return next.find((a) => a.id === id) ?? null;
}

// Database rows win: a local copy of a row the database already has (same
// id, or same title and body) is dropped instead of shown twice.
export function mergeNews(db: Announcement[], local: LocalNews[]): LocalNews[] {
  const seen = new Set(db.map((a) => a.id));
  const seenText = new Set(db.map((a) => `${a.title}\n${a.body}`));
  const extra = local.filter((a) => !seen.has(a.id) && !seenText.has(`${a.title}\n${a.body}`));
  return sortNews([...(db as LocalNews[]), ...extra]);
}

// ---- notifications -------------------------------------------------------

export interface LocalNotification extends NotificationRow {
  // Empty means kingdom-wide (everyone on this device); set means it is
  // meant for that one account, e.g. a transfer that landed for them.
  user_id?: string;
}

const NOTIFICATIONS_KEY = 'ak-notifications';

const forUser = (n: LocalNotification, uid?: string) => !n.user_id || n.user_id === uid;

export function listLocalNotifications(uid?: string): LocalNotification[] {
  return readList<LocalNotification>(NOTIFICATIONS_KEY)
    .filter((n) => n && n.id && forUser(n, uid))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function notifyLocal(
  type: string,
  params: Record<string, string | number> = {},
  userId = '',
): LocalNotification {
  const item: LocalNotification = {
    id: newId('local-notif'),
    type,
    params,
    is_read: false,
    created_at: new Date().toISOString(),
    user_id: userId,
  };
  writeList(
    NOTIFICATIONS_KEY,
    [item, ...readList<LocalNotification>(NOTIFICATIONS_KEY)].slice(0, 200),
  );
  return item;
}

export function unreadLocalCount(uid?: string): number {
  return listLocalNotifications(uid).filter((n) => !n.is_read).length;
}

export function markLocalRead(id: string) {
  writeList(
    NOTIFICATIONS_KEY,
    readList<LocalNotification>(NOTIFICATIONS_KEY).map((n) =>
      n.id === id ? { ...n, is_read: true } : n,
    ),
  );
}

export function markAllLocalRead(uid?: string) {
  writeList(
    NOTIFICATIONS_KEY,
    readList<LocalNotification>(NOTIFICATIONS_KEY).map((n) =>
      forUser(n, uid) ? { ...n, is_read: true } : n,
    ),
  );
}

// ---- support contacts ----------------------------------------------------

// Written by the admin panel under this key while the database is down.
export interface LocalContact {
  id: string;
  label_ar: string;
  label_en: string;
  value: string;
  url: string | null;
  note_ar?: string | null;
  note_en?: string | null;
  sort_order: number;
}

export function readLocalContacts(): LocalContact[] {
  return readList<Partial<LocalContact>>('ak-contacts')
    .filter((c) => c && typeof c.value === 'string' && c.value.trim())
    .map((c, i) => ({
      id: c.id || `local-contact-${i}`,
      label_ar: c.label_ar ?? '',
      label_en: c.label_en ?? c.label_ar ?? '',
      value: c.value as string,
      url: c.url ?? null,
      sort_order: typeof c.sort_order === 'number' ? c.sort_order : i,
    }))
    .sort((a, b) => a.sort_order - b.sort_order);
}

// Database contacts win; local ones only fill in what the database lacks.
export function mergeContacts(db: Contact[], local: LocalContact[]): LocalContact[] {
  const seen = new Set(db.map((c) => c.value.trim().toLowerCase()));
  const fromDb: LocalContact[] = db.map((c, i) => ({
    id: c.id,
    label_ar: c.label_ar,
    label_en: c.label_en,
    value: c.value,
    url: c.url,
    note_ar: c.note_ar ?? null,
    note_en: c.note_en ?? null,
    sort_order: i,
  }));
  return [...fromDb, ...local.filter((c) => !seen.has(c.value.trim().toLowerCase()))];
}

// ---- wallet ledger -------------------------------------------------------

export interface LedgerEntry {
  id: string;
  amount: number; // signed: positive came in, negative went out
  kind: string; // transfer_out | transfer_in | reward | shop | daily | ...
  other?: string; // the other member's username, for transfers
  created_at: string;
}

const ledgerKey = (uid: string) => `ak-ledger-${uid}`;

export function listLedger(uid: string): LedgerEntry[] {
  if (!uid) return [];
  return readList<LedgerEntry>(ledgerKey(uid))
    .filter((e) => e && e.id && typeof e.amount === 'number')
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function addLedger(uid: string, amount: number, kind: string, other?: string): LedgerEntry {
  const entry: LedgerEntry = {
    id: newId('ledger'),
    amount,
    kind,
    other,
    created_at: new Date().toISOString(),
  };
  if (uid) writeList(ledgerKey(uid), [entry, ...listLedger(uid)].slice(0, 200));
  return entry;
}

// Arabic-Indic (٠١٢٣) and Eastern Arabic (۰۱۲۳) digits count the same as
// Latin ones, so an amount typed either way means the same number.
export function parseAmount(raw: string): number {
  const latin = raw
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[\s,٬]/g, '');
  // Digits only: "1e3" or "0x10" should not quietly become an amount.
  return /^\d+$/.test(latin) ? Number(latin) : NaN;
}

export interface TransferResult {
  amount: number;
  recipientId: string;
  recipientName: string;
  balance: number;
}

// Move points between two accounts registered on this device. The balance
// everyone sees (games, shop, wallet) is the progress balance, so both
// sides move there and both ledgers get their line.
export function transferLocal(
  fromUid: string,
  fromName: string,
  toUsername: string,
  amount: number,
): TransferResult {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('invalid_amount');
  const recipient = localAccounts().find((a) => nameKey(a.username) === nameKey(toUsername));
  if (!recipient) throw new Error('recipient_not_found');
  if (recipient.id === fromUid || nameKey(recipient.username) === nameKey(fromName))
    throw new Error('self_transfer');
  const mine = loadProgress(fromUid);
  if (mine.balance < amount) throw new Error('insufficient_funds');
  const theirs = loadProgress(recipient.id);
  if (!Number.isSafeInteger(theirs.balance + amount)) throw new Error('invalid_amount');
  saveProgress(fromUid, { ...mine, balance: mine.balance - amount });
  saveProgress(recipient.id, { ...theirs, balance: theirs.balance + amount });
  addLedger(fromUid, -amount, 'transfer_out', recipient.username);
  addLedger(recipient.id, amount, 'transfer_in', fromName);
  notifyLocal('transfer_received', { amount, from: fromName }, recipient.id);
  return {
    amount,
    recipientId: recipient.id,
    recipientName: recipient.username,
    balance: mine.balance - amount,
  };
}

// ---- daily stamps (task signals) -----------------------------------------

// "Did this member do X today" on Cairo time: reading the news, opening
// the dashboard with a branch chosen, and the like.
export function stampToday(uid: string, kind: string) {
  if (!uid) return;
  try {
    localStorage.setItem(`ak-stamp-${uid}-${kind}`, cairoDay());
  } catch {
    /* private mode */
  }
}

export function stampedToday(uid: string, kind: string): boolean {
  try {
    return Boolean(uid) && localStorage.getItem(`ak-stamp-${uid}-${kind}`) === cairoDay();
  } catch {
    return false;
  }
}

// ---- bundled help answers ------------------------------------------------

export interface FaqCategory {
  id: string;
  name_ar: string;
  name_en: string;
}

export interface FaqArticle {
  id: string;
  category_id: string;
  question_ar: string;
  question_en: string;
  answer_ar: string;
  answer_en: string;
}

export const LOCAL_FAQ_CATEGORIES: FaqCategory[] = [
  { id: 'local-cat-branches', name_ar: 'الأقسام والمناصب', name_en: 'Branches and positions' },
  { id: 'local-cat-points', name_ar: 'النقاط والألعاب', name_en: 'Points and games' },
  { id: 'local-cat-account', name_ar: 'الحساب والقواعد', name_en: 'Account and rules' },
];

// Answers that match how the site works today, shown until the help tables
// in the database have their own. Database articles win when they exist.
export const LOCAL_FAQ: FaqArticle[] = [
  {
    id: 'local-faq-branches',
    category_id: 'local-cat-branches',
    question_ar: 'إيه أقسام المملكة وإزاي أنضم لقسم؟',
    question_en: 'What are the kingdom branches and how do I join one?',
    answer_ar:
      'المملكة فيها ستة أقسام: ZERO وKING وFIRE وECLIPSE وSTELLAR وNOVA، والمبرمجين ليهم قايمة فوق لوحدهم. بتختار قسمك وانت بتعمل الحساب، وتقدر تشوف أعضاء كل قسم وأدمنه من صفحة الأقسام. تغيير القسم بعد التسجيل بيكون عن طريق الإدارة.',
    answer_en:
      'The kingdom has six branches: ZERO, KING, FIRE, ECLIPSE, STELLAR and NOVA. The programmers are in the top menu, not a branch. You pick your branch when you register, and the Guilds page shows each branch with its members and admins. Moving to another branch later goes through the admins.',
  },
  {
    id: 'local-faq-ranks',
    category_id: 'local-cat-branches',
    question_ar: 'إيه الفرق بين الرتبة والمنصب الإداري؟',
    question_en: 'What is the difference between a rank and an admin position?',
    answer_ar:
      'الرتبة لقب شرفي بيزيد مع نشاطك وبتطلب ترقيته من صفحة الرتب. المنصب الإداري مسؤولية: رئيس ونائب رئيس وإمبراطور ونائب إمبراطور وأمير قسم، وكل فرع فيه أكتر من أدمن بيساعدوا في إدارته. الرئيس هو اللي يعيّن شاغلي المناصب.',
    answer_en:
      'A rank is an honour title that grows with your activity; you request a promotion from the Ranks page. An admin position is a responsibility: president, vice president, emperor, vice emperor and branch admiral, with several admins helping run each branch. The president appoints who holds each position.',
  },
  {
    id: 'local-faq-positions',
    category_id: 'local-cat-branches',
    question_ar: 'إزاي أعرف مين شاغل المناصب في قسمي؟',
    question_en: 'How do I see who holds the positions in my branch?',
    answer_ar:
      'صفحة القيادة فيها الهيكل الإداري وشاغلي كل منصب، وصفحة كل قسم فيها أعضاؤه وأدمنه. لو المنصب مكتوب جنبه إنه متاح يبقى لسه ما اتعيّن فيه حد، والتعيين من الرئيس بس.',
    answer_en:
      'The Leadership page lists the hierarchy and who holds each seat, and each branch page lists its members and admins. A seat marked vacant has nobody appointed yet, and only the president makes appointments.',
  },
  {
    id: 'local-faq-games',
    category_id: 'local-cat-points',
    question_ar: 'إزاي أكسب نقاط من الألعاب؟',
    question_en: 'How do I earn points from games?',
    answer_ar:
      'صفحة الألعاب فيها ألعاب برهان نقاط افتراضية (بلاك جاك وتخمين وسلوت وعجلة حظ) وألعاب مهارة مكسبها على قد أدائك، لحد ٦٠ نقطة للعبة و٣٠٠ نقطة في اليوم. النقاط افتراضية بس ومفيش فلوس حقيقية.',
    answer_en:
      'The Games page has games played with virtual points (blackjack, guess, slots and wheel) and skill games that pay by performance, up to 60 points a game and 300 a day. Points are virtual only, never real money.',
  },
  {
    id: 'local-faq-streak',
    category_id: 'local-cat-points',
    question_ar: 'إيه سلسلة الدخول اليومية والدروع والتنصيف؟',
    question_en: 'What are the daily streak, shields and the halving?',
    answer_ar:
      'كل يوم تدخل وتستلم مكافأة السلسلة من لوحة التحكم، والمكافأة بتكبر كل ما السلسلة تطول. كل ٧ أيام ورا بعض تكسب درع يحمي سلسلتك لو فاتك يوم. وكل اتنين بيتنصّف اللي فوق ١٠٠٠ نقطة بس، ورصيدك لحد ١٠٠٠ في أمان.',
    answer_en:
      'Claim the streak reward on the dashboard every day and it grows the longer your streak runs. Every 7 days in a row earns a shield that protects the streak if you miss a day. Each Monday only the part of a balance above 1000 points is halved; up to 1000 is safe.',
  },
  {
    id: 'local-faq-wallet',
    category_id: 'local-cat-points',
    question_ar: 'إزاي أحوّل نقاط لعضو تاني؟',
    question_en: 'How do I send points to another member?',
    answer_ar:
      'من صفحة المحفظة اكتب اسم العضو زي ما هو مسجل والمبلغ، ولازم رصيدك يكفي والمبلغ يكون رقم صحيح. التحويل بيظهر في سجل معاملاتك ومعاملاته على طول. النقاط افتراضية ومفيش تحويل لفلوس حقيقية.',
    answer_en:
      'On the Wallet page, write the member name exactly as registered and the amount; your balance must cover it and the amount must be a whole number. The transfer shows in both histories right away. Points are virtual and never turn into real money.',
  },
  {
    id: 'local-faq-account',
    category_id: 'local-cat-account',
    question_ar: 'نسيت كلمة السر، أعمل إيه؟',
    question_en: 'I forgot my password. What can I do?',
    answer_ar:
      'لو حسابك على الجهاز ده، افتح صفحة استعادة كلمة المرور واكتب اسمك وكلمة السر الحالية وكلمة سر جديدة. استعادة البريد الإلكتروني بتشتغل بس لما قاعدة بيانات المملكة تكون متوصلة وسجلت ببريدك.',
    answer_en:
      'If your account lives on this device, open the password recovery page and enter your name, your current password and a new one. Email recovery only works once the kingdom database is connected and you registered with an email.',
  },
  {
    id: 'local-faq-rules',
    category_id: 'local-cat-account',
    question_ar: 'إيه قواعد المملكة والإنذارات والحظر؟',
    question_en: 'What are the kingdom rules, warnings and bans?',
    answer_ar:
      '٣ إنذارات يعملوا حظر أو كتم مؤقت ٢٤ ساعة، و٦ إنذارات أو حظرين مؤقتين يعملوا حظر دائم، والإنذار بيعدي بعد ٣ أيام من غير مخالفة جديدة. التفاصيل في صفحة القواعد، والعقوبات على الموقع بس.',
    answer_en:
      '3 warnings bring a 24-hour temporary ban or mute, 6 warnings or 2 temporary bans bring a permanent ban, and a warning expires after 3 days with no new violation. Details are on the Rules page, and sanctions apply on this site only.',
  },
  {
    id: 'local-faq-titles',
    category_id: 'local-cat-points',
    question_ar: 'إزاي أجيب لقب أو زخرفة لاسمي؟',
    question_en: 'How do I get a title or a name decoration?',
    answer_ar:
      'الألقاب والزخارف بتتشري بالنقاط من المتجر وبتتفعّل على طول، وبعض الإنجازات في صفحة المهام بتدي لقب مع المكافأة. لازم تكون مسجل دخولك عشان الشراء والاستلام يتحفظوا على حسابك.',
    answer_en:
      'Titles and decorations are bought with points in the Shop and apply right away, and some achievements on the Rewards page grant a title with the reward. You need to be signed in so purchases and claims save to your account.',
  },
];

// Client-side search over the bundled answers. Every word has to appear
// somewhere in the question or answer, in either language.
export function searchLocalFaq(
  query: string,
  lang: string,
  articles: FaqArticle[] = LOCAL_FAQ,
): FaqArticle[] {
  const words = normalizeText(query)
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  if (!words.length) return [];
  const scored = articles
    .map((a) => {
      const question = normalizeText(lang === 'ar' ? a.question_ar : a.question_en);
      const haystack = normalizeText(
        `${a.question_ar} ${a.answer_ar} ${a.question_en} ${a.answer_en}`,
      );
      if (!words.every((w) => haystack.includes(w))) return null;
      const score = words.reduce((sum, w) => sum + (question.includes(w) ? 2 : 1), 0);
      return { a, score };
    })
    .filter((x): x is { a: FaqArticle; score: number } => x !== null);
  return scored.sort((x, y) => y.score - x.score).map((x) => x.a);
}

// "Was this helpful" answers, kept on the device so the thanks sticks.
const FEEDBACK_KEY = 'ak-help-feedback';

export function recordHelpFeedback(id: string, helpful: boolean) {
  try {
    const raw = JSON.parse(localStorage.getItem(FEEDBACK_KEY) ?? '{}') as Record<string, boolean>;
    localStorage.setItem(FEEDBACK_KEY, JSON.stringify({ ...raw, [id]: helpful }));
  } catch {
    /* private mode */
  }
}

export function hasHelpFeedback(id: string): boolean {
  try {
    const raw = JSON.parse(localStorage.getItem(FEEDBACK_KEY) ?? '{}') as Record<string, boolean>;
    return id in raw;
  } catch {
    return false;
  }
}
