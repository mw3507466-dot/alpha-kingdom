import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, unwrap, isConfigured } from '../../lib/supabase';
import { applyLanguage, applyTheme, type Lang } from '../../lib/i18n';
import { rememberedPresident } from '../../lib/president';
import { isTopSeat, permissionsFor, roleLevel, topRoleName } from '../../lib/roles';

export interface Profile {
  id: string;
  username: string;
  anime_nickname: string;
  bio: string;
  avatar_url: string | null;
  guild_id: string | null;
  pending_guild_slug?: string | null;
  rank_id: string | null;
  title?: string;
  salary?: number;
  language: Lang;
  theme: 'dark' | 'light';
  status: string;
  joined_at: string;
}
interface Ctx {
  session: Session | null;
  profile: Profile | null;
  permissions: string[];
  roleKeys: string[];
  isPresident: boolean;
  isAdmin: boolean;
  roleLevel: number;
  roleName: string;
  isAdmiral: boolean;
  loading: boolean;
  can: (p: string) => boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<Ctx | null>(null);

interface RoleRow {
  roles: { key: string; role_permissions: { permission_key: string }[] } | null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [isAdmiral, setIsAdmiral] = useState(false);
  const [roleKeys, setRoleKeys] = useState<string[]>([]);
  const [loading, setLoading] = useState(isConfigured);
  const uid = session?.user.id;

  useEffect(() => {
    if (!isConfigured) return;
    supabase.auth
      .getSession()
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
        supabase
          .from('user_roles')
          .select('roles(key, role_permissions(permission_key))')
          .eq('user_id', id),
      );
      const leaders = await unwrap<{ id: string }[]>(
        supabase.from('guild_leaders').select('id').eq('user_id', id).eq('is_active', true),
      );
      setPermissions([
        ...new Set(
          roles.flatMap((r) => r.roles?.role_permissions.map((x) => x.permission_key) ?? []),
        ),
      ]);
      setRoleKeys(roles.map((r) => r.roles?.key).filter((k): k is string => Boolean(k)));
      setIsAdmiral(leaders.length > 0);
      // Mark activity for the branch "active members" numbers; ignore failures
      // on databases that do not have the function yet.
      supabase.rpc('touch_last_seen').then(
        () => undefined,
        () => undefined,
      );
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
      load(uid).catch(() => {
        // No profile row yet (database not set up): fall back to the signup
        // metadata so the member still sees their name and chosen branch.
        const m = session?.user.user_metadata ?? {};
        if (typeof m.username === 'string' && m.username) {
          setProfile({
            id: uid,
            username: m.username,
            anime_nickname: typeof m.anime_nickname === 'string' ? m.anime_nickname : m.username,
            bio: '',
            avatar_url: null,
            guild_id: null,
            pending_guild_slug: typeof m.guild_slug === 'string' ? m.guild_slug : null,
            rank_id: null,
            language: m.language === 'en' ? 'en' : 'ar',
            theme: 'dark',
            status: 'active',
            joined_at: session?.user.created_at ?? new Date().toISOString(),
          });
        } else setProfile(null);
      });
    } else {
      setProfile(null);
      setPermissions([]);
      setRoleKeys([]);
      setIsAdmiral(false);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, load]);

  // One hierarchy: founder > vice founder > emperor > vice emperor > admiral.
  // "president" is the old name for the top seat and keeps founder-level access.
  const level = roleLevel(roleKeys, isAdmiral);
  const isPresident = isTopSeat(roleKeys, rememberedPresident(uid));
  const isAdmin = isPresident || level <= 5 || permissions.includes('members.view');
  const allPermissions = useMemo(
    () => [...new Set([...permissions, ...permissionsFor(roleKeys, isAdmiral)])],
    [permissions, roleKeys, isAdmiral],
  );
  const value = useMemo<Ctx>(
    () => ({
      session,
      profile,
      permissions: allPermissions,
      roleKeys,
      isPresident,
      isAdmin,
      roleLevel: level,
      roleName: topRoleName(roleKeys, profile?.language ?? 'ar', isAdmiral),
      isAdmiral,
      loading,
      can: (p) => isPresident || allPermissions.includes(p),
      refresh: async () => {
        if (uid) await load(uid);
      },
      signOut: async () => {
        await supabase.auth.signOut();
      },
    }),
    [session, profile, allPermissions, roleKeys, isPresident, isAdmin, level, isAdmiral, loading, uid, load],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): Ctx {
  const c = useContext(AuthCtx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
