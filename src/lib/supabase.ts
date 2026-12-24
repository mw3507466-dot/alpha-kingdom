import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const isConfigured = Boolean(url && key);

// Only the public (publishable) key is ever used in the browser. Access is enforced by Row Level Security.
export const supabase = createClient(url ?? 'http://localhost:54321', key ?? 'not-configured', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/**
 * Typed boundary between PostgREST responses and our row interfaces.
 *
 * The client is created without generated `Database` types, so the compiler cannot know relationship
 * cardinality and infers embedded relations inconsistently (often as arrays). At runtime PostgREST
 * returns:
 *   - a single object (or null) for many-to-one embeds, i.e. when THIS table holds the foreign key
 *     (profiles.guild_id -> guilds, profiles.rank_id -> rank_definitions, rank_requests.user_id -> profiles,
 *      transactions.from_user/to_user -> profiles, guild_leaders.user_id -> profiles, user_roles.role_id -> roles);
 *   - an array for one-to-many embeds, i.e. when the OTHER table holds the foreign key (roles -> role_permissions).
 * The interfaces in src/types/models.ts and the page-local row types follow exactly that schema.
 * `data` is accepted as `unknown` and narrowed once, here, to the caller-declared row type.
 */
export async function unwrap<T>(
  p: PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}
