// Row shapes follow the actual PostgREST runtime output (see unwrap() in lib/supabase.ts):
// many-to-one embeds are objects (nullable when the FK column is nullable); one-to-many embeds are arrays.
export interface Guild {
  id: string;
  slug: string;
  name: string;
  description_ar: string;
  description_en: string;
  logo_url: string | null;
  is_archived: boolean;
}
export interface Rank {
  id: string;
  level: number;
  name_en: string;
  name_ar: string;
}
export interface Announcement {
  id: string;
  title: string;
  body: string;
  is_pinned: boolean;
  status: string;
  created_at: string;
  guild_id: string | null;
}
export interface MemberRow {
  id: string;
  username: string;
  anime_nickname: string;
  title?: string;
  avatar_url: string | null;
  guilds: { name: string } | null;
  rank_definitions: Rank | null;
}
export interface NotificationRow {
  id: string;
  type: string;
  params: Record<string, string | number>;
  is_read: boolean;
  created_at: string;
}
export interface TxRow {
  id: string;
  amount: number;
  kind: string;
  created_at: string;
  from_user: string | null;
  to_user: string | null;
  from: { username: string } | null;
  to: { username: string } | null;
}
export interface HelpCategory {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
}
export interface HelpArticle {
  id: string;
  category_id: string;
  question_ar: string;
  question_en: string;
  answer_ar: string;
  answer_en: string;
}
export interface SearchHit {
  id: string;
  category_id: string;
  question: string;
  answer: string;
  score: number;
}
export interface Contact {
  id: string;
  key: string;
  label_ar: string;
  label_en: string;
  kind: 'username' | 'phone';
  value: string;
  url: string | null;
}
