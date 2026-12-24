import { supabase, unwrap } from './supabase';

// Escape LIKE wildcards so usernames with "_" match exactly (case-insensitive).
export const escapeLike = (v: string) => v.replace(/[\\%_]/g, (c) => '\\' + c);

export async function findUserId(username: string): Promise<string | null> {
  const rows = await unwrap<{ id: string }[]>(
    supabase.from('profiles').select('id').ilike('username', escapeLike(username.trim())).limit(1),
  );
  return rows[0]?.id ?? null;
}
