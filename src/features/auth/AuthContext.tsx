import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, unwrap, isConfigured } from '../../lib/supabase';
import { applyLanguage, applyTheme, type Lang } from '../../lib/i18n';

export interface Profile {
  id: string; username: string; anime_nickname: string; bio: string; avatar_url: string | null;
  guild_id: string | null; rank_id: string | null; language: Lang; theme: 'dark' | 'light'; status: string; joined_at: string;
}
interface Ctx {
  session: Session | null; profile: Profile | null; permissions: string[]; isAdmiral: boolean; loading: boolean;
  can: (p: string) => boolean; refresh: () => Promise<void>; signOut: () => Promise<void>;
}
const AuthCtx = createContext<Ctx | null>(null);

interface RoleRow { roles: { role_permissions: { permission_key: string }[] } | null }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [isAdmiral, setIsAdmiral] = useState(false);
  const [loading, setLoading] = useState(isConfigured);
  const uid = session?.user.id;

  useEffect(() => {
    if (!isConfigured) return;
    supabase.auth.getSession()
      .then(({ data }) => {
        setSession(data.session);
        if (!data.session) setLoading(false);
      })
      .catch(() => setLoading(false));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const load = useCallback(async (id: string) => {
    try {
      const p = await unwrap<Profile>(supabase.from('profiles').select('*').eq('id', id).single());
      setProfile(p);
      const roles = await unwrap<RoleRow[]>(
        supabase.from('user_roles').select('roles(role_permissions(permission_key))').eq('user_id', id),
      );
      const leaders = await unwrap<{ id: string }[]>(
        supabase.from('guild_leaders').select('id').eq('user_id', id).eq('is_active', true),
      );
      setPermissions([...new Set(roles.flatMap((r) => r.roles?.role_permissions.map((x) => x.permission_key) ?? []))]);
      setIsAdmiral(leaders.length > 0);
      applyLanguage(p.language); // saved preference wins after login
      applyTheme(p.theme);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isConfigured) return;
    if (uid) {
      setLoading(true);
      load(uid).catch(() => setProfile(null)); // guard shows an error state instead of a blank page
    } else {
      setProfile(null);
      setPermissions([]);
      setIsAdmiral(false);
      setLoading(false);
    }
  }, [uid, load]);

  const value = useMemo<Ctx>(
    () => ({
      session, profile, permissions, isAdmiral, loading,
      can: (p) => permissions.includes(p),
      refresh: async () => { if (uid) await load(uid); },
      signOut: async () => { await supabase.auth.signOut(); },
    }),
    [session, profile, permissions, isAdmiral, loading, uid, load],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): Ctx {
  const c = useContext(AuthCtx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
