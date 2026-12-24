import { supabase } from './supabase';
import { loadProgress, saveProgress } from './progress';

// When the kingdom database is connected its wallet is the real balance.
// Copies it onto the device; returns null (and changes nothing) otherwise.
export async function adoptServerBalance(uid: string): Promise<number | null> {
  if (!uid || uid === 'guest' || uid.startsWith('local-')) return null;
  try {
    const { data } = await supabase.from('wallets').select('balance').eq('user_id', uid).single();
    const balance = data ? Number(data.balance) : NaN;
    if (!Number.isFinite(balance)) return null;
    saveProgress(uid, { ...loadProgress(uid), balance });
    return balance;
  } catch {
    return null;
  }
}
