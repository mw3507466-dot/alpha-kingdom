import { supabase, unwrap } from './supabase';

// Escape LIKE wildcards so usernames with "_" match exactly (case-insensitive).
export const escapeLike = (v: string) => v.replace(/[\\%_]/g, (c) => '\\' + c);

export async function findUserId(username: string): Promise<string | null> {
  // Admins type the name they see in the directory, which is the display
  // name, so search both it and the username in the database.
  const clean = escapeLike(username.trim()).replace(/"/g, '');
  const rows = await unwrap<{ id: string }[]>(
    supabase
      .from('profiles')
      .select('id')
      .or(`username.ilike."${clean}",anime_nickname.ilike."${clean}"`)
      .limit(1),
  );
  return rows[0]?.id ?? null;
}
