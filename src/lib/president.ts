import { supabase } from './supabase';

// The president password lives only on the server as a hash the site cannot
// read. Signing in or registering with it makes the account president.
export async function claimPresidentOnServer(password: string): Promise<boolean> {
  try {
    const { data } = await supabase.rpc('claim_president', { p_code: password });
    return data === true;
  } catch {
    return false;
  }
}
