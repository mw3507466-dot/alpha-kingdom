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
import {
  currentLocalAccount,
  databaseReady,
  endLocalSession,
  nameKey,
  updateLocalAccount,
  type LocalAccount,
} from '../../lib/localAccounts';
import { isTopSeat, permissionsFor, roleLevel, topRoleName } from '../../lib/roles';
import { isBranchAdmin, localRolesFor } from '../../lib/localAdmin';
import { POSITION_ORDER } from '../../lib/hierarchy';

export interface Profile {
  id: string;
  username: string;
  anime_nickname: string;
  bio: string;
  contact?: string;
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
  // One of the two protected admins (Houda and Kayan), per the server.
  isProtected: boolean;
  roleLevel: number;
  roleName: string;
  isAdmiral: boolean;
  loading: boolean;
  // True while the signed-in account lives on this device because the
  // kingdom database is not set up yet.
  isLocal: boolean;
  setLocalAccount: (account: LocalAccount | null) => void;
  can: (p: string) => boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<Ctx | null>(null);

interface RoleRow {
  roles: { key: string; role_permissions: { permission_key: string }[] } | null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [serverSession, setServerSession] = useState<Session | null>(null);
  const [localAccount, setLocalAccount] = useState<LocalAccount | null>(() =>
    currentLocalAccount(),
  );
  // A leftover session from a database without the kingdom tables must not
  // disable the on-device account: probe once and ignore it when not ready.
  const [dbReady, setDbReady] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    void databaseReady().then((ready) => alive && setDbReady(ready));
    return () => {
      alive = false;
    };
  }, []);
  const usableServerSession = dbReady === false ? null : serverSession;
  // A real database session always wins; the on-device account fills in
  // until the database is set up, in the same shape the pages already use.
  const session: Session | null = useMemo(
    () =>
      usableServerSession ??
      (localAccount
        ? ({
            access_token: 'on-device',
            refresh_token: '',
            expires_in: 0,
            token_type: 'bearer',
            user: {
              id: localAccount.id,
              email: localAccount.email || undefined,
              created_at: localAccount.joinedAt,
              user_metadata: {
                username: localAccount.username,
                anime_nickname: localAccount.nickname || localAccount.username,
                guild_slug: localAccount.guildSlug ?? '',
                language: localAccount.language,
              },
            },
          } as unknown as Session)
        : null),
    [usableServerSession, localAccount],
  );
  const isLocal = !usableServerSession && Boolean(localAccount);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [isAdmiral, setIsAdmiral] = useState(false);
  const [isProtected, setIsProtected] = useState(false);
  const [roleKeys, setRoleKeys] = useState<string[]>([]);
  const [positionOrder, setPositionOrder] = useState<number | null>(null);
  const [loading, setLoading] = useState(isConfigured && !currentLocalAccount());
  const uid = session?.user.id;

  useEffect(() => {
    if (!isConfigured) return;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        setServerSession(data.session);
        if (!data.session) setLoading(false);
      })
      .catch(() => setLoading(false));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setServerSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const load = useCallback(async (id: string) => {
    try {
      const p = await unwrap<Profile>(
        supabase
          .from('profiles')
          .select(
            'id, username, anime_nickname, bio, avatar_url, guild_id, pending_guild_slug, rank_id, title, language, theme, status, joined_at',
          )
          .eq('id', id)
          .single(),
      );
      const { data: salary } = await supabase.rpc('my_salary');
      const { data: myContact } = await supabase.rpc('my_contact');
      if (typeof myContact === 'string') p.contact = myContact;
      if (typeof salary === 'number') p.salary = salary;
      setProfile(p);
      // Protection first: if a later query hiccups, the admin button
      // must not vanish for a protected account.
      for (let i = 0; i < 3; i++) {
        const { data: flag, error } = await supabase.rpc('am_i_protected');
        if (!error) {
          setIsProtected(flag === true);
          break;
        }
      }
      const roles = await unwrap<RoleRow[]>(
        supabase
          .from('user_roles')
          .select('roles(key, role_permissions(permission_key))')
          .eq('user_id', id),
      ).catch(() => [] as RoleRow[]);
      const leaders = await unwrap<{ id: string }[]>(
        supabase.from('guild_leaders').select('id').eq('user_id', id).eq('is_active', true),
      ).catch(() => [] as { id: string }[]);
      setPermissions([
        ...new Set(
          roles.flatMap((r) => r.roles?.role_permissions.map((x) => x.permission_key) ?? []),
        ),
      ]);
      setRoleKeys(roles.map((r) => r.roles?.key).filter((k): k is string => Boolean(k)));
      setIsAdmiral(leaders.length > 0);
      const seats = await supabase
        .from('guild_positions')
        .select('position_key')
        .eq('user_id', id);
      const orders = (seats.data ?? [])
        .map((r) => POSITION_ORDER[r.position_key as string])
        .filter((n): n is number => typeof n === 'number');
      setPositionOrder(orders.length ? Math.min(...orders) : null);
      applyLanguage(p.language); // saved preference wins after login
      applyTheme(p.theme);
    } finally {
      setLoading(false);
    }
  }, []);

  // Mark activity for the branch "active members" numbers. One timer only,
  // cleared on sign-out; failures are ignored on databases without the function.
  const serverUid = usableServerSession?.user.id;
  useEffect(() => {
    if (!isConfigured || !serverUid) return;
    const beat = () =>
      supabase.rpc('touch_last_seen').then(
        () => undefined,
        () => undefined,
      );
    void beat();
    const timer = window.setInterval(beat, 60000);
    return () => window.clearInterval(timer);
  }, [serverUid]);

  useEffect(() => {
    if (!isConfigured) return;
    if (uid && usableServerSession) {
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
            contact: '',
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
    } else if (!localAccount) {
      setProfile(null);
      setPermissions([]);
      setRoleKeys([]);
      setIsAdmiral(false);
      setIsProtected(false);
      setPositionOrder(null);
      setLoading(false);
    }
  }, [uid, load, localAccount, usableServerSession, session]);

  // On-device account: the profile comes from the local registry, so the
  // dashboard, branches, games and president tools all see a real member.
  useEffect(() => {
    if (usableServerSession || !localAccount) return;
    // Keep "active in the last 7 days" honest for members who stay logged in.
    if (Date.now() - new Date(localAccount.lastSeen).getTime() > 3600_000) {
      const touched = updateLocalAccount(localAccount.id, {
        lastSeen: new Date().toISOString(),
      });
      if (touched) setLocalAccount(touched);
    }
    // A ban/mute the president set on this device restricts the account.
    let status = 'active';
    try {
      const map = JSON.parse(localStorage.getItem('ak-member-admin') ?? '{}') as Record<
        string,
        { status?: string; bannedUntil?: string; mutedUntil?: string }
      >;
      const entry = map[nameKey(localAccount.username)];
      const until = entry?.bannedUntil ? new Date(entry.bannedUntil).getTime() : 0;
      if (entry?.status === 'banned' || entry?.status === 'kicked')
        status = until && until < Date.now() ? 'active' : 'banned';
    } catch {
      /* ignore */
    }
    setProfile({
      id: localAccount.id,
      username: localAccount.username,
      anime_nickname: localAccount.nickname || localAccount.username,
      bio: localAccount.bio,
      contact: localAccount.contact,
      avatar_url: (localAccount as { avatar?: string }).avatar ?? null,
      guild_id: null,
      pending_guild_slug: localAccount.guildSlug,
      rank_id: null,
      language: localAccount.language,
      theme: localAccount.theme,
      status,
      joined_at: localAccount.joinedAt,
    });
    setPermissions([]);
    setRoleKeys([
      ...(localAccount.president ? ['president'] : []),
      ...localRolesFor(localAccount.username),
    ]);
    setIsAdmiral(isBranchAdmin(localAccount.username));
    setIsProtected(false);
    setLoading(false);
    applyLanguage(localAccount.language);
    applyTheme(localAccount.theme);
  }, [usableServerSession, localAccount]);

  // One hierarchy: founder > vice founder > emperor > vice emperor > admiral.
  // "president" is the old name for the top seat and keeps founder-level access.
  const level = roleLevel(roleKeys, isAdmiral);
  const isPresident = isTopSeat(
    roleKeys,
    Boolean(localAccount?.president && isLocal),
  );
  const isStrongAdmin = isPresident || (positionOrder !== null && positionOrder <= 9);
  const isLightAdmin = positionOrder !== null && positionOrder >= 10 && positionOrder <= 21;
  const isAdmin =
    isProtected || isStrongAdmin || isLightAdmin || level <= 5 || permissions.includes('members.view');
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
      isProtected,
      roleLevel: level,
      roleName: topRoleName(roleKeys, profile?.language ?? 'ar', isAdmiral),
      isAdmiral,
      loading,
      isLocal,
      setLocalAccount,
      can: (p) =>
        (p === 'salaries.manage'
          ? isProtected ||
          roleKeys.some((k) =>
              ['founder', 'president', 'kingdom_founder', 'vice_kingdom_founder'].includes(k),
            )
          : isProtected || isStrongAdmin || allPermissions.includes(p)) ||
        (isLightAdmin &&
          ['members.view', 'members.warn', 'members.ban', 'guilds.manage_members'].includes(p)),
      refresh: async () => {
        if (isLocal && localAccount) {
          const fresh = currentLocalAccount();
          if (fresh) setLocalAccount(fresh);
        } else if (uid) await load(uid);
      },
      signOut: async () => {
        endLocalSession();
        setLocalAccount(null);
        setProfile(null);
        await supabase.auth.signOut().catch(() => undefined);
      },
    }),
    [
      session,
      profile,
      allPermissions,
      roleKeys,
      isPresident,
      isAdmin,
      isProtected,
      isStrongAdmin,
      isLightAdmin,
      level,
      isAdmiral,
      loading,
      isLocal,
      localAccount,
      uid,
      load,
    ],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): Ctx {
  const c = useContext(AuthCtx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
