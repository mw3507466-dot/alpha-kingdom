import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { errorText, isBackendDown } from '../lib/errors';
import { findUserId } from '../lib/members';
import { fmtDate, fmtNumber, pickName } from '../lib/format';
import type { Guild, Rank } from '../types/models';
import { GUILD_FLAGS, guildDisplayName, guildOptions } from '../lib/guilds';
import { localAccounts, nameKey } from '../lib/localAccounts';
import { fetchKingdom } from '../lib/guildData';
import {
  LOCAL_RANKS,
  activeSanctionsCount,
  adjustLocalBalance,
  appendLocalAudit,
  branchAdmins,
  branchSlugsFor,
  clearBranchAdmins,
  findLocalMember,
  localAudit,
  localKickRequests,
  localRankRequests,
  localReports,
  localWarnings,
  parseAmountInput,
  payAllLocalSalaries,
  payLocalSalary,
  rankOptions,
  requestKickLocal,
  reviewLocalKickRequest,
  reviewLocalRankRequest,
  roleOptions,
  sanctionLocalMember,
  setBranchAdmin,
  setLocalMemberSalary,
  setLocalMemberTitle,
  setLocalRank,
  setLocalRole,
  setLocalReportStatus,
  unbanLocalMember,
  warnLocalMember,
} from '../lib/localAdmin';
import AdminExtras from './AdminExtras';

interface Stats {
  total_members: number;
  active_members: number;
  new_reports: number;
  pending_rank_requests: number;
  transactions_7d: number;
  active_sanctions: number;
}
interface PendingReq {
  id: string;
  reason: string;
  created_at: string;
  profiles: { username: string; anime_nickname: string } | null;
  rank_definitions: Rank | null;
}
interface ReportRow {
  id: string;
  category: string;
  description: string;
  status: string;
  created_at: string;
  reported?: string;
}
interface AuditRow {
  id: string;
  action: string;
  target_type: string | null;
  created_at: string;
  details: unknown;
}

interface RoleRow {
  id: string;
  key: string;
  name_en: string;
  name_ar: string;
  level: number;
}
interface KickReq {
  id: string;
  reason: string;
  created_at: string;
  target: { username: string; anime_nickname: string } | null;
  requester: { username: string; anime_nickname: string } | null;
}
interface WarningRow {
  id: string;
  reason: string;
  created_at: string;
  profiles: { username: string; anime_nickname: string } | null;
}

const REPORT_STATUSES = ['new', 'under_review', 'accepted', 'rejected', 'closed'];

export default function Admin() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { can, isPresident, isAdmin, refresh, profile, roleKeys } = useAuth();
  const myRoles = roleKeys ?? [];
  const actor = profile?.username ?? '';
  const [leaderGuild, setLeaderGuild] = useState('');
  const [leaderUser, setLeaderUser] = useState('');
  const [roleUser, setRoleUser] = useState('');
  const [roleKey, setRoleKey] = useState('');
  const [ok, setOk] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [member, setMember] = useState('');
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [rankId, setRankId] = useState('');
  const [memberTitle, setMemberTitle] = useState('');
  const [salary, setSalary] = useState('');
  const [paidCount, setPaidCount] = useState<number | null>(null);
  const [localTick, setLocalTick] = useState(0);
  void localTick;
  const feedbackRef = useRef<HTMLDivElement>(null);

  // Bring the result message to the president instead of leaving it at the
  // top of a long page while he works in a section far below.
  useEffect(() => {
    if (err || ok) feedbackRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [err, ok]);

  const stats = useQuery(`admin-stats:${can('members.view')}`, async (): Promise<Stats | null> => {
    if (!can('members.view')) return null;
    try {
      return await unwrap<Stats>(supabase.rpc('admin_dashboard_stats'));
    } catch {
      // Database not set up yet: count the members on this device and read
      // the queues from the on-device stores instead of showing fake zeros.
      const kingdom = await fetchKingdom();
      return {
        total_members: kingdom.totals.members,
        active_members: kingdom.totals.active,
        new_reports: localReports().filter((r) => r.status === 'new').length,
        pending_rank_requests: localRankRequests().filter((r) => r.status === 'pending').length,
        transactions_7d: 0,
        active_sanctions: activeSanctionsCount(),
      };
    }
  });
  const guilds = useQuery('admin-guilds', async () => {
    try {
      return await unwrap<Guild[]>(
        supabase.from('guilds').select('*').eq('is_archived', false).order('name'),
      );
    } catch {
      return [] as Guild[];
    }
  });
  const roles = useQuery('admin-roles', async () => {
    try {
      return await unwrap<RoleRow[]>(supabase.from('roles').select('*').order('level'));
    } catch {
      return [] as RoleRow[];
    }
  });
  const reqs = useQuery(`admin-reqs:${can('ranks.approve_requests')}`, async () => {
    try {
      return await unwrap<PendingReq[]>(
        supabase
          .from('rank_requests')
          .select(
            'id, reason, created_at, profiles!rank_requests_user_id_fkey(username, anime_nickname), rank_definitions(*)',
          )
          .eq('status', 'pending')
          .order('created_at'),
      );
    } catch {
      return [] as PendingReq[];
    }
  });
  const reports = useQuery(`admin-reports:${can('reports.view')}`, async () => {
    if (!can('reports.view') && !isPresident) return [] as ReportRow[];
    try {
      return await unwrap<ReportRow[]>(
        supabase
          .from('reports')
          .select('id, category, description, status, created_at')
          .order('created_at', { ascending: false })
          .limit(20),
      );
    } catch {
      return [] as ReportRow[];
    }
  });
  const audit = useQuery(`admin-audit:${can('audit.view')}`, async () => {
    if (!can('audit.view') && !isPresident) return [] as AuditRow[];
    try {
      return await unwrap<AuditRow[]>(
        supabase
          .from('administration_audit_logs')
          .select('id, action, target_type, created_at, details')
          .order('created_at', { ascending: false })
          .limit(50),
      );
    } catch {
      return [] as AuditRow[];
    }
  });
  const ranks = useQuery('admin-ranks', async () => {
    try {
      return await unwrap<Rank[]>(supabase.from('rank_definitions').select('*').order('level'));
    } catch {
      return [] as Rank[];
    }
  });
  const kicks = useQuery(`admin-kicks:${isAdmin}`, async () => {
    if (!isAdmin) return [] as KickReq[];
    try {
      return await unwrap<KickReq[]>(
        supabase
          .from('kick_requests')
          .select(
            'id, reason, created_at, target:profiles!kick_requests_user_id_fkey(username, anime_nickname), requester:profiles!kick_requests_requested_by_fkey(username, anime_nickname)',
          )
          .eq('status', 'pending')
          .order('created_at'),
      );
    } catch {
      return [] as KickReq[];
    }
  });
  const warnings = useQuery(`admin-warnings:${isAdmin}`, async () => {
    if (!isAdmin) return [] as WarningRow[];
    try {
      return await unwrap<WarningRow[]>(
        supabase
          .from('warnings')
          .select(
            'id, reason, created_at, profiles!warnings_user_id_fkey(username, anime_nickname)',
          )
          .order('created_at', { ascending: false })
          .limit(20),
      );
    } catch {
      return [] as WarningRow[];
    }
  });

  // No guild rows back means the tables are not there yet: every tool then
  // works on this device. When rows do come back the database is tried
  // first and the on-device copy only catches a missing-table answer.
  const localMode = guilds.data !== undefined && guilds.data.length === 0;
  const isSelf = (username: string) =>
    !!actor && !!username.trim() && nameKey(username) === nameKey(actor);
  // Only the founder/president seat hands out vice_founder. A remembered
  // president may have no role rows loaded, hence the empty-roles case.
  const canGrantViceFounder =
    myRoles.includes('president') ||
    myRoles.includes('founder') ||
    (isPresident && myRoles.length === 0);

  async function run(action: () => Promise<unknown>, confirmText?: string) {
    if (busy) return;
    if (confirmText && !window.confirm(confirmText)) return;
    setErr('');
    setOk(false);
    setBusy(true);
    try {
      await action();
      setOk(true);
      setLocalTick((n) => n + 1);
      audit.reload();
      stats.reload();
    } catch (x) {
      setErr(errorText(x, t));
    } finally {
      setBusy(false);
    }
  }
  async function targetId(username: string): Promise<string> {
    const id = await findUserId(username);
    if (!id) throw new Error('user_not_found');
    return id;
  }
  const backendGone = (x: unknown) =>
    isBackendDown(x) || (x instanceof Error && x.message === 'user_not_found');

  // One member tool, two homes: the database when it answers, this device
  // when it does not (or when the member only exists here).
  const onMember = (
    local: () => unknown,
    db: (id: string) => Promise<unknown>,
    guardSelf = false,
  ) =>
    run(async () => {
      if (guardSelf && isSelf(member)) throw new Error('cannot_modify_self');
      const localMember = findLocalMember(member);
      if (localMember && localMode) {
        await local();
      } else {
        try {
          await db(await targetId(member));
        } catch (x) {
          if (localMember && backendGone(x)) await local();
          else if (!localMember && isBackendDown(x)) throw new Error('local_user_not_found');
          else throw x;
        }
      }
      kicks.reload();
      warnings.reload();
    });

  const review = (id: string, approve: boolean) =>
    run(async () => {
      if (!approve && !(notes[id] ?? '').trim()) throw new Error('reason_required');
      if (localRankRequests().some((r) => r.id === id)) {
        reviewLocalRankRequest(id, approve, notes[id] ?? '', actor);
      } else {
        await unwrap<null>(
          supabase.rpc('review_rank_request', {
            p_request_id: id,
            p_approve: approve,
            p_note: notes[id] ?? '',
          }),
        );
      }
      reqs.reload();
    });
  const setStatus = (id: string, status: string) =>
    run(async () => {
      if (localReports().some((r) => r.id === id)) {
        setLocalReportStatus(id, status, actor);
      } else {
        await unwrap<null>(
          supabase.rpc('update_report', { p_id: id, p_status: status, p_notes: '' }),
        );
      }
      reports.reload();
    });

  // The seven branches always list, even before the database is set up.
  // A branch with an official-<slug> id lives on this device only. The
  // president sees every branch; another admin only his own, and when his
  // branch is unknown the section stays hidden rather than wide open.
  const branchChoices = guildOptions(guilds.data);
  const myBranchSlugs = actor
    ? [...new Set([...branchSlugsFor(actor), findLocalMember(actor)?.guildSlug ?? ''])].filter(
        Boolean,
      )
    : [];
  const visibleBranches = isPresident
    ? branchChoices
    : branchChoices.filter((g) => myBranchSlugs.includes(g.slug));
  const chosenBranch = visibleBranches.find((g) => g.id === leaderGuild);
  const chosenAdmins = chosenBranch ? branchAdmins(chosenBranch.slug) : [];

  const assignAdmiral = () =>
    run(async () => {
      if (!chosenBranch) throw new Error('user_not_found');
      const local = () => {
        if (!findLocalMember(leaderUser)) throw new Error('local_user_not_found');
        setBranchAdmin(chosenBranch.slug, leaderUser, false);
        appendLocalAudit('add_branch_admin', leaderUser.trim(), actor);
      };
      if (chosenBranch.id.startsWith('official-') || localMode) {
        local();
        return;
      }
      try {
        await unwrap<null>(
          supabase.rpc('assign_guild_leader', {
            p_guild: leaderGuild,
            p_user: await targetId(leaderUser),
          }),
        );
      } catch (x) {
        if (backendGone(x)) local();
        else throw x;
      }
    });
  const removeAdmiral = () =>
    run(
      async () => {
        if (!chosenBranch) throw new Error('user_not_found');
        const local = () => {
          clearBranchAdmins(chosenBranch.slug);
          appendLocalAudit('clear_branch_admins', chosenBranch.slug, actor);
        };
        if (chosenBranch.id.startsWith('official-') || localMode) {
          local();
          return;
        }
        try {
          await unwrap<null>(supabase.rpc('remove_guild_leader', { p_guild: leaderGuild }));
        } catch (x) {
          if (backendGone(x)) local();
          else throw x;
        }
      },
      `${t('admin.removeAdmiral')} — ${chosenBranch ? guildDisplayName(chosenBranch.name) : ''}`,
    );
  const removeBranchAdmin = (name: string) =>
    run(async () => {
      if (!chosenBranch) throw new Error('user_not_found');
      const local = () => {
        // A name typed by hand must belong to a member here; a chip that is
        // already listed can always be taken off again.
        if (!findLocalMember(name) && !chosenAdmins.some((n) => nameKey(n) === nameKey(name)))
          throw new Error('local_user_not_found');
        setBranchAdmin(chosenBranch.slug, name, true);
        appendLocalAudit('remove_branch_admin', name.trim(), actor);
      };
      if (chosenBranch.id.startsWith('official-') || localMode) {
        local();
        return;
      }
      try {
        await unwrap<null>(
          supabase.rpc('remove_guild_admin', {
            p_guild: leaderGuild,
            p_user: await targetId(name),
          }),
        );
      } catch (x) {
        if (backendGone(x)) local();
        else throw x;
      }
    });

  // Roles and ranks: database rows win when they exist; before that the
  // grant is kept on this device and shows in the member lists.
  const changeRole = (remove: boolean) =>
    run(async () => {
      if (!remove && roleKey === 'vice_founder' && !canGrantViceFounder)
        throw new Error('forbidden');
      const local = async () => {
        if (!findLocalMember(roleUser)) throw new Error('local_user_not_found');
        setLocalRole(roleUser, roleKey, remove);
        appendLocalAudit(remove ? 'revoke_role' : 'grant_role', roleUser.trim(), actor);
        await refresh();
      };
      if ((roles.data?.length ?? 0) === 0 || localMode) {
        await local();
        return;
      }
      try {
        await unwrap<null>(
          supabase.rpc(remove ? 'revoke_role' : 'grant_role', {
            p_user: await targetId(roleUser),
            p_role_key: roleKey,
          }),
        );
      } catch (x) {
        if (backendGone(x)) await local();
        else throw x;
      }
    });
  const grantRole = () => changeRole(false);
  const revokeRole = () => changeRole(true);

  const makeAdmin = () =>
    onMember(
      async () => {
        setLocalRole(member, 'admin', false);
        appendLocalAudit('make_admin', member.trim(), actor);
        await refresh();
      },
      (id) => unwrap<null>(supabase.rpc('grant_role', { p_user: id, p_role_key: 'admin' })),
    );
  const removeAdminRole = () =>
    onMember(
      async () => {
        setLocalRole(member, 'admin', true);
        appendLocalAudit('remove_admin', member.trim(), actor);
        await refresh();
      },
      (id) => unwrap<null>(supabase.rpc('revoke_role', { p_user: id, p_role_key: 'admin' })),
      true,
    );
  const assignRank = () =>
    run(async () => {
      // The same select carries every seat from the kingdom list, not
      // only the numbered ladder: role:<key> grants that seat.
      if (rankId.startsWith('role:')) {
        const key = rankId.slice(5);
        try {
          await unwrap<null>(
            supabase.rpc('grant_role', { p_user: await targetId(member), p_role_key: key }),
          );
        } catch (x) {
          if (!backendGone(x)) throw x;
          if (!findLocalMember(member)) throw new Error('local_user_not_found');
          setLocalRole(member, key, false);
          appendLocalAudit('grant_role', member.trim(), actor);
        }
        return;
      }
      const local = () => {
        if (!findLocalMember(member)) throw new Error('local_user_not_found');
        const level = rankOptions(ranks.data).find((r) => r.id === rankId)?.level;
        const localRank = LOCAL_RANKS.find((r) => r.id === rankId || r.level === level);
        if (!localRank) throw new Error('invalid_rank');
        setLocalRank(member, localRank.id);
        appendLocalAudit('assign_rank', member.trim(), actor);
      };
      if ((ranks.data?.length ?? 0) === 0 || localMode) {
        local();
        return;
      }
      try {
        await unwrap<null>(
          supabase.rpc('admin_assign_rank', {
            p_user: await targetId(member),
            p_rank: rankId,
            p_note: reason,
          }),
        );
      } catch (x) {
        if (backendGone(x)) local();
        else throw x;
      }
    });
  const needReason = () => {
    if (!reason.trim()) throw new Error('reason_required');
  };
  const kickNow = () =>
    run(
      async () => {
        needReason();
        if (isSelf(member)) throw new Error('cannot_modify_self');
        const localMember = findLocalMember(member);
        if (localMember && localMode) {
          sanctionLocalMember(member, 'permanent', reason, actor);
        } else {
          try {
            await unwrap<string>(
              supabase.rpc('ban_member', {
                p_user: await targetId(member),
                p_kind: 'permanent',
                p_reason: reason,
                p_hours: null,
              }),
            );
          } catch (x) {
            if (localMember && backendGone(x))
              sanctionLocalMember(member, 'permanent', reason, actor);
            else if (!localMember && isBackendDown(x)) throw new Error('local_user_not_found');
            else throw x;
          }
        }
        kicks.reload();
        warnings.reload();
      },
      `${t('admin.kick')} — ${member.trim()}`,
    );
  const unban = () =>
    onMember(
      () => unbanLocalMember(member, actor),
      (id) => unwrap<null>(supabase.rpc('unban_member', { p_user: id })),
    );
  const mute = () =>
    onMember(
      () => {
        needReason();
        return sanctionLocalMember(member, 'mute', reason, actor);
      },
      (id) => {
        needReason();
        return unwrap<string>(
          supabase.rpc('ban_member', { p_user: id, p_kind: 'mute', p_reason: reason, p_hours: 24 }),
        );
      },
      true,
    );
  const tempBan = () =>
    onMember(
      () => {
        needReason();
        return sanctionLocalMember(member, 'temporary', reason, actor);
      },
      (id) => {
        needReason();
        return unwrap<string>(
          supabase.rpc('ban_member', {
            p_user: id,
            p_kind: 'temporary',
            p_reason: reason,
            p_hours: 24,
          }),
        );
      },
      true,
    );
  const money = (sign: number) => {
    const value = parseAmountInput(amount);
    const action = () =>
      onMember(
        () => {
          if (value === null) throw new Error('invalid_amount');
          return adjustLocalBalance(member, sign * value, actor);
        },
        (id) => {
          if (value === null) throw new Error('invalid_amount');
          return unwrap<string>(
            supabase.rpc('admin_adjust_balance', {
              p_user: id,
              p_delta: sign * value,
              p_reason: reason || 'admin adjustment',
            }),
          );
        },
      );
    if (sign < 0 && value !== null && !window.confirm(`${t('admin.takeMoney')} — ${member.trim()}`))
      return Promise.resolve();
    return action();
  };
  const warn = () =>
    onMember(
      () => warnLocalMember(member, reason, actor),
      (id) => {
        needReason();
        return unwrap<string>(supabase.rpc('warn_member', { p_user: id, p_reason: reason }));
      },
      true,
    );
  const requestKick = () =>
    onMember(
      () => requestKickLocal(member, reason, actor),
      (id) => {
        needReason();
        return unwrap<string>(supabase.rpc('request_kick', { p_user: id, p_reason: reason }));
      },
      true,
    );
  const setTitle = () =>
    onMember(
      () => setLocalMemberTitle(member, memberTitle, actor),
      (id) =>
        unwrap<null>(supabase.rpc('set_member_title', { p_user: id, p_title: memberTitle.trim() })),
    );
  const setSalaryAmount = () =>
    onMember(
      () => {
        const value = parseAmountInput(salary, true);
        if (value === null) throw new Error('invalid_amount');
        return setLocalMemberSalary(member, value, actor);
      },
      (id) => {
        const value = parseAmountInput(salary, true);
        if (value === null) throw new Error('invalid_amount');
        return unwrap<null>(supabase.rpc('set_member_salary', { p_user: id, p_amount: value }));
      },
    );
  const payOne = () =>
    onMember(
      () => payLocalSalary(member, actor),
      (id) => unwrap<null>(supabase.rpc('pay_salary', { p_user: id })),
    );
  const payAll = () =>
    run(async () => {
      if (localMode) {
        setPaidCount(payAllLocalSalaries(actor));
        return;
      }
      try {
        const n = await unwrap<number>(supabase.rpc('pay_salaries'));
        setPaidCount(n);
      } catch (x) {
        if (!isBackendDown(x)) throw x;
        setPaidCount(payAllLocalSalaries(actor));
      }
    }, t('admin.payAllSalaries'));
  const reviewKick = (id: string, approve: boolean) =>
    run(async () => {
      if (!approve && !(notes[id] ?? '').trim()) throw new Error('reason_required');
      if (localKickRequests().some((r) => r.id === id)) {
        reviewLocalKickRequest(id, approve, notes[id] ?? '', actor);
      } else {
        await unwrap<null>(
          supabase.rpc('review_kick_request', {
            p_id: id,
            p_approve: approve,
            p_note: notes[id] ?? '',
          }),
        );
      }
      kicks.reload();
    });

  // On-device rows sit next to database rows in every list, so nothing the
  // president did while the tables were missing disappears from view.
  const mergedKicks: KickReq[] = [
    ...localKickRequests()
      .filter((r) => r.status === 'pending')
      .map((r) => ({
        id: r.id,
        reason: r.reason,
        created_at: r.created_at,
        target: { username: r.username, anime_nickname: r.username },
        requester: { username: r.requestedBy, anime_nickname: r.requestedBy },
      })),
    ...(kicks.data ?? []),
  ];
  const mergedWarnings: WarningRow[] = [
    ...localWarnings().map((w) => ({
      id: w.id,
      reason: w.reason,
      created_at: w.created_at,
      profiles: { username: w.username, anime_nickname: w.username },
    })),
    ...(warnings.data ?? []),
  ].slice(0, 30);
  const mergedReqs: PendingReq[] = [
    ...localRankRequests()
      .filter((r) => r.status === 'pending')
      .map((r) => ({
        id: r.id,
        reason: r.reason,
        created_at: r.created_at,
        profiles: { username: r.username, anime_nickname: r.username },
        rank_definitions: LOCAL_RANKS.find((x) => x.id === r.rank) ?? null,
      })),
    ...(reqs.data ?? []),
  ];
  const mergedReports: ReportRow[] = [
    ...localReports().map((r) => ({
      id: r.id,
      category: r.category,
      description: r.description,
      status: r.status,
      created_at: r.created_at,
      reported: r.reported,
    })),
    ...(reports.data ?? []),
  ];
  const mergedAudit: AuditRow[] = [
    ...localAudit().map((a) => ({
      id: a.id,
      action: a.action,
      target_type: a.target || null,
      created_at: a.created_at,
      details: null,
    })),
    ...(audit.data ?? []),
  ]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 30);

  const s = stats.data ?? undefined;
  const localNewReports = localReports().filter((r) => r.status === 'new').length;
  const cards: Array<[string, number | undefined]> = [
    ['admin.totalMembers', s?.total_members],
    ['admin.activeMembers', s?.active_members],
    ['admin.newReports', s ? Math.max(s.new_reports, localNewReports) : undefined],
    ['admin.pendingRanks', s ? Math.max(s.pending_rank_requests, mergedReqs.length) : undefined],
    ['admin.tx7d', s?.transactions_7d],
    ['admin.sanctions', s ? Math.max(s.active_sanctions, activeSanctionsCount()) : undefined],
    ['admin.pendingKicks', mergedKicks.length],
  ];
  const amountValid = parseAmountInput(amount) !== null;
  const salaryValid = parseAmountInput(salary, true) !== null;
  const selfTarget = isSelf(member);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('admin.title')}</h1>
      <div ref={feedbackRef}>
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        {ok && (
          <p className="ok" role="status">
            {t('admin.done')}
          </p>
        )}
      </div>
      {localMode && <p className="muted text-sm">{t('admin.localMode')}</p>}
      <datalist id="ak-local-members">
        {localAccounts().map((a) => (
          <option key={a.id} value={a.username} />
        ))}
      </datalist>
      {can('members.view') && (
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-3">
          {cards.map(([k, v]) => (
            <div key={k} className="card">
              <p className="muted text-sm">{t(k)}</p>
              <p className="text-2xl">{v === undefined ? '…' : fmtNumber(v, lang)}</p>
            </div>
          ))}
        </div>
      )}
      {isAdmin && (
        <section className="card space-y-3">
          <h2 className="font-semibold">
            {isPresident ? t('admin.presidentTools') : t('admin.adminTools')}
          </h2>
          <p className="muted text-sm">{t('admin.newsHint')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              className="input"
              placeholder={t('admin.username')}
              aria-label={t('admin.username')}
              list="ak-local-members"
              maxLength={60}
              value={member}
              onChange={(e) => setMember(e.target.value)}
            />
            <input
              className="input"
              placeholder={t('admin.reason')}
              aria-label={t('admin.reason')}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              className="btn btn-gold"
              disabled={busy || !member.trim() || !reason.trim() || selfTarget}
              onClick={() => void warn()}
            >
              {t('admin.warn')}
            </button>
            {!isPresident && (
              <button
                className="btn btn-ghost"
                disabled={busy || !member.trim() || !reason.trim() || selfTarget}
                onClick={() => void requestKick()}
              >
                {t('admin.requestKick')}
              </button>
            )}
            <button
              className="btn btn-ghost"
              disabled={busy || !member.trim() || !reason.trim() || selfTarget}
              onClick={() => void mute()}
            >
              {t('admin.mute')}
            </button>
            {isPresident && (
              <button
                className="btn btn-ghost"
                disabled={busy || !member.trim() || !reason.trim() || selfTarget}
                onClick={() => void tempBan()}
              >
                {t('admin.tempBan')}
              </button>
            )}
          </div>
          {isPresident && (
            <>
              <div className="flex gap-2 flex-wrap">
                <button
                  className="btn btn-gold"
                  disabled={busy || !member.trim()}
                  onClick={() => void makeAdmin()}
                >
                  {t('admin.makeAdmin')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={busy || !member.trim() || selfTarget}
                  onClick={() => void removeAdminRole()}
                >
                  {t('admin.removeAdmin')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={busy || !member.trim() || !reason.trim() || selfTarget}
                  onClick={() => void kickNow()}
                >
                  {t('admin.kick')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={busy || !member.trim()}
                  onClick={() => void unban()}
                >
                  {t('admin.unban')}
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  className="input"
                  aria-label={t('admin.rank')}
                  value={rankId}
                  onChange={(e) => setRankId(e.target.value)}
                >
                  <option value="">{t('admin.rank')}</option>
                  <optgroup label={lang === 'ar' ? 'المناصب والرتب العليا' : 'Seats and high ranks'}>
                    {roleOptions(roles.data).map((r) => (
                      <option key={r.id} value={`role:${r.key}`}>
                        {pickName(r, lang)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={lang === 'ar' ? 'نظام الرتب' : 'Rank ladder'}>
                    {rankOptions(ranks.data).map((r) => (
                      <option key={r.id} value={r.id}>
                        {pickName(r, lang)}
                      </option>
                    ))}
                  </optgroup>
                </select>
                <button
                  className="btn btn-gold"
                  disabled={busy || !member.trim() || !rankId}
                  onClick={() => void assignRank()}
                >
                  {t('admin.assignRank')}
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  className="input"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={7}
                  placeholder={t('admin.amount')}
                  aria-label={t('admin.amount')}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <button
                  className="btn btn-gold"
                  disabled={busy || !member.trim() || !amountValid}
                  onClick={() => void money(1)}
                >
                  {t('admin.addMoney')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={busy || !member.trim() || !amountValid}
                  onClick={() => void money(-1)}
                >
                  {t('admin.takeMoney')}
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  className="input"
                  placeholder={t('admin.memberTitle')}
                  aria-label={t('admin.memberTitle')}
                  maxLength={40}
                  value={memberTitle}
                  onChange={(e) => setMemberTitle(e.target.value)}
                />
                <button
                  className="btn btn-gold"
                  disabled={busy || !member.trim()}
                  onClick={() => void setTitle()}
                >
                  {t('admin.setTitle')}
                </button>
              </div>
              {can('salaries.manage') && (
              <>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  className="input"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={7}
                  placeholder={t('admin.salary')}
                  aria-label={t('admin.salary')}
                  value={salary}
                  onChange={(e) => setSalary(e.target.value)}
                />
                <button
                  className="btn btn-gold"
                  disabled={busy || !member.trim() || !salaryValid}
                  onClick={() => void setSalaryAmount()}
                >
                  {t('admin.setSalary')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={busy || !member.trim()}
                  onClick={() => void payOne()}
                >
                  {t('admin.paySalary')}
                </button>
              </div>
              <div className="flex gap-2 items-center flex-wrap">
                <button className="btn btn-gold" disabled={busy} onClick={() => void payAll()}>
                  {t('admin.payAllSalaries')}
                </button>
                {paidCount !== null && (
                  <span className="ok">{t('admin.salariesPaid', { count: paidCount })}</span>
                )}
              </div>
              </>
              )}
            </>
          )}
        </section>
      )}
      {isAdmin && (
        <section className="card">
          <h2 className="font-semibold mb-2">{t('admin.kickRequests')}</h2>
          {mergedKicks.length === 0 && <p className="muted">{t('admin.noKickRequests')}</p>}
          <ul className="space-y-4">
            {mergedKicks.map((k) => (
              <li key={k.id} className="space-y-2">
                <p>
                  {k.target?.anime_nickname} (@{k.target?.username}){' '}
                  <span className="muted text-sm">
                    · {t('admin.requestedBy')} {k.requester?.anime_nickname}
                  </span>
                </p>
                <p className="muted text-sm">{k.reason}</p>
                {isPresident && (
                  <>
                    <input
                      className="input"
                      placeholder={t('admin.reviewNote')}
                      maxLength={500}
                      value={notes[k.id] ?? ''}
                      onChange={(e) => setNotes((n) => ({ ...n, [k.id]: e.target.value }))}
                    />
                    <div className="flex gap-2 flex-wrap">
                      <button
                        className="btn btn-gold"
                        disabled={busy}
                        onClick={() => void reviewKick(k.id, true)}
                      >
                        {t('admin.approve')}
                      </button>
                      <button
                        className="btn btn-ghost"
                        disabled={busy || !(notes[k.id] ?? '').trim()}
                        onClick={() => void reviewKick(k.id, false)}
                      >
                        {t('admin.reject')}
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
          <h2 className="font-semibold mt-6 mb-2">{t('admin.warnings')}</h2>
          {mergedWarnings.length === 0 && <p className="muted">{t('admin.noWarnings')}</p>}
          <ul className="space-y-1 text-sm">
            {mergedWarnings.map((w) => (
              <li key={w.id}>
                <span className="muted">{fmtDate(w.created_at, lang)}</span> —{' '}
                {w.profiles?.anime_nickname} (@{w.profiles?.username}): {w.reason}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(can('ranks.approve_requests') || isPresident) && (
        <section className="card">
          <h2 className="font-semibold mb-2">{t('admin.pendingRanks')}</h2>
          {mergedReqs.length === 0 && <p className="muted">{t('common.empty')}</p>}
          <ul className="space-y-4">
            {mergedReqs.map((r) => (
              <li key={r.id} className="space-y-2">
                <p>
                  {r.profiles?.anime_nickname} (@{r.profiles?.username}) →{' '}
                  <strong>{pickName(r.rank_definitions, lang)}</strong>
                </p>
                <p className="muted text-sm">{r.reason}</p>
                <input
                  className="input"
                  placeholder={t('admin.reviewNote')}
                  maxLength={500}
                  value={notes[r.id] ?? ''}
                  onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                />
                <div className="flex gap-2 flex-wrap">
                  <button
                    className="btn btn-gold"
                    disabled={busy}
                    onClick={() => void review(r.id, true)}
                  >
                    {t('admin.approve')}
                  </button>
                  <button
                    className="btn btn-ghost"
                    disabled={busy || !(notes[r.id] ?? '').trim()}
                    onClick={() => void review(r.id, false)}
                  >
                    {t('admin.reject')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(can('guilds.manage_members') || isAdmin) && visibleBranches.length > 0 && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t('admin.branchAdmins')}</h2>
          <select
            className="input"
            aria-label={t('admin.guild')}
            value={leaderGuild}
            onChange={(e) => setLeaderGuild(e.target.value)}
          >
            <option value="">{t('admin.guild')}</option>
            {visibleBranches.map((g) => (
              <option key={g.id} value={g.id}>
                {GUILD_FLAGS} {guildDisplayName(g.name)}
              </option>
            ))}
          </select>
          {chosenBranch && chosenAdmins.length > 0 && (
            <div className="flex gap-2 flex-wrap items-center">
              {chosenAdmins.map((name) => (
                <span key={name} className="badge holder-badge">
                  🛡️ {name}
                  <button
                    type="button"
                    className="ms-1"
                    disabled={busy}
                    aria-label={`${t('admin.removeBranchAdmin')} ${name}`}
                    onClick={() => void removeBranchAdmin(name)}
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
          )}
          <input
            className="input"
            placeholder={t('admin.username')}
            aria-label={t('admin.username')}
            list="ak-local-members"
            maxLength={60}
            value={leaderUser}
            onChange={(e) => setLeaderUser(e.target.value)}
          />
          <div className="flex gap-2 flex-wrap">
            <button
              className="btn btn-gold"
              disabled={busy || !leaderGuild || !leaderUser.trim()}
              onClick={() => void assignAdmiral()}
            >
              {t('admin.addBranchAdmin')}
            </button>
            <button
              className="btn btn-ghost"
              disabled={busy || !leaderGuild || !leaderUser.trim()}
              onClick={() => void removeBranchAdmin(leaderUser)}
            >
              {t('admin.removeBranchAdmin')}
            </button>
            <button
              className="btn btn-ghost"
              disabled={busy || !leaderGuild}
              onClick={() => void removeAdmiral()}
            >
              {t('admin.removeAdmiral')}
            </button>
          </div>
        </section>
      )}
      {(can('settings.manage') || isPresident) && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t('admin.roles')}</h2>
          <input
            className="input"
            placeholder={t('admin.username')}
            aria-label={t('admin.username')}
            list="ak-local-members"
            maxLength={60}
            value={roleUser}
            onChange={(e) => setRoleUser(e.target.value)}
          />
          <select
            className="input"
            aria-label={t('admin.role')}
            value={roleKey}
            onChange={(e) => setRoleKey(e.target.value)}
          >
            <option value="">{t('admin.role')}</option>
            {roleOptions(roles.data)
              .filter((r) => r.key !== 'founder' && r.key !== 'president')
              .filter((r) => r.key !== 'vice_founder' || canGrantViceFounder)
              .map((r) => (
                <option key={r.id} value={r.key}>
                  {pickName(r, lang)}
                </option>
              ))}
          </select>
          <div className="flex gap-2 flex-wrap">
            <button
              className="btn btn-gold"
              disabled={busy || !roleKey || !roleUser.trim()}
              onClick={() => void grantRole()}
            >
              {t('admin.grant')}
            </button>
            <button
              className="btn btn-ghost"
              disabled={busy || !roleKey || !roleUser.trim()}
              onClick={() => void revokeRole()}
            >
              {t('admin.revoke')}
            </button>
          </div>
        </section>
      )}
      {(can('reports.view') || isPresident) && (
        <section className="card">
          <h2 className="font-semibold mb-2">{t('admin.reports')}</h2>
          {mergedReports.length === 0 && <p className="muted">{t('common.empty')}</p>}
          <ul className="space-y-3">
            {mergedReports.map((r) => (
              <li key={r.id}>
                <p className="text-sm muted">
                  {fmtDate(r.created_at, lang)} ·{' '}
                  {t(`reports.categories.${r.category}`, r.category)}
                  {r.reported ? ` · @${r.reported}` : ''}
                </p>
                <p className="whitespace-pre-wrap">{r.description}</p>
                {(can('reports.manage') || isPresident) && (
                  <select
                    className="input mt-1"
                    aria-label={t('admin.setStatus')}
                    disabled={busy}
                    value={r.status}
                    onChange={(e) => void setStatus(r.id, e.target.value)}
                  >
                    {REPORT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {t(`status.${st}`)}
                      </option>
                    ))}
                  </select>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <AdminExtras />
      {(can('audit.view') || isPresident) && (
        <section className="card">
          <h2 className="font-semibold mb-2">{t('admin.audit')}</h2>
          {mergedAudit.length === 0 && <p className="muted">{t('common.empty')}</p>}
          <ul className="space-y-1 text-sm">
            {mergedAudit.map((a) => {
              const labels: Record<string, string> = {
                position_assigned: lang === 'ar' ? 'خد منصب' : 'got a position',
                position_removed: lang === 'ar' ? 'اتشال من منصبه' : 'lost a position',
                role_granted: lang === 'ar' ? 'خد منصب إداري' : 'got an admin role',
                role_revoked: lang === 'ar' ? 'اتشال من منصبه الإداري' : 'lost an admin role',
              };
              const holder =
                a.details && typeof a.details === 'object' && 'holder' in a.details
                  ? String((a.details as { holder?: unknown }).holder ?? '')
                  : '';
              return (
                <li key={a.id}>
                  <span className="muted">{fmtDate(a.created_at, lang)}</span> —{' '}
                  {holder ? `${holder} ` : ''}
                  {labels[a.action] ?? a.action}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
