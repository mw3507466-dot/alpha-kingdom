import { supabase } from './supabase';

// The kingdom newspaper link lives in the database so everyone sees the
// same one, not only the device that saved it.
export async function fetchNewspaperLink(): Promise<string> {
  const { data, error } = await supabase
    .from('kingdom_links')
    .select('value')
    .eq('key', 'newspaper')
    .maybeSingle();
  if (error || !data?.value) return '';
  const value = String(data.value).trim();
  return /^https:\/\/(chat\.whatsapp\.com|wa\.me)\//.test(value) ? value : '';
}

export async function saveNewspaperLink(value: string): Promise<void> {
  const { error } = await supabase.rpc('set_kingdom_link', {
    p_key: 'newspaper',
    p_value: value.trim(),
  });
  if (error) throw error;
}
