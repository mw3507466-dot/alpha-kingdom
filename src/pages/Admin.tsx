import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { errorText } from '../lib/errors';
import { findUserId } from '../lib/members';
import { fmtDate, fmtNumber, pickName } from '../lib/format';
import type { Guild, Rank } from '../types/models';
import { GUILD_FLAGS, guildDisplayName, guildOptions } from '../lib/guilds';
import { localAccounts } from '../lib/localAccounts';
import { fetchKingdom } from '../lib/guildData';
import {
  branchAdmins, clearBranchAdmins, findLocalMember, rankOptions, roleOptions,
  setBranchAdmin, setLocalRank, setLocalRole,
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
  const { can, isPresident, isAdmin, refresh } = useAuth();
  const [leaderGuild, setLeaderGuild] = useState('');
  const [leaderUser, setLeaderUser] = useState('');
  const [roleUser, setRoleUser] = useState('');
  const [roleKey, setRoleKey] = useState('');
  const [ok, setOk] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [member, setMember] = useState('');
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [rankId, setRankId] = useState('');
  const [memberTitle, setMemberTitle] = useState('');
  const [salary, setSalary] = useState('');
  const [paidCount, setPaidCount] = useState<number | null>(null);
  const stats = useQuery(`admin-stats:${can('members.view')}`, async (): Promise<Stats | null> => {
    if (!can('members.view')) return null;
    try {
      return await unwrap<Stats>(supabase.rpc('admin_dashboard_stats'));
    } catch {
      // Database not set up yet: count the members on this device instead
      // of leaving the cards on "…" forever.
      const kingdom = await fetchKingdom();
      return {
        total_members: kingdom.totals.members,
        active_members: kingdom.totals.active,
        new_reports: 0,
        pending_rank_requests: 0,
        transactions_7d: 0,
        active_sanctions: 0,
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
  const reports = useQuery(`admin-reports:${can('reports.view')}`, async () =>
    can('reports.view')
      ? unwrap<ReportRow[]>(
          supabase
            .from('reports')
            .select('id, category, description, status, created_at')
            .order('created_at', { ascending: false })
            .limit(20),
        )
      : [],
  );
  const audit = useQuery(`admin-audit:${can('audit.view')}`, async () =>
    can('audit.view')
      ? unwrap<AuditRow[]>(
          supabase
            .from('administration_audit_logs')
            .select('id, action, target_type, created_at, details')
            .order('created_at', { ascending: false })
            .limit(20),
        )
      : [],
  );
  const ranks = useQuery('admin-ranks', async () => {
    try {
      return await unwrap<Rank[]>(supabase.from('rank_definitions').select('*').order('level'));
    } catch {
      return [] as Rank[];
    }
  });
  // Warnings / kick requests arrive with the president-admin migration; show empty until then.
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

  async function review(id: string, approve: boolean) {
    setErr('');
    try {
      await unwrap<null>(
        supabase.rpc('review_rank_request', {
          p_request_id: id,
          p_approve: approve,
          p_note: notes[id] ?? '',
        }),
      );
      reqs.reload();
      stats.reload();
      audit.reload();
    } catch (x) {
      setErr(errorText(x, t));
    }
  }
  async function setStatus(id: string, status: string) {
    setErr('');
    try {
      await unwrap<null>(
        supabase.rpc('update_report', { p_id: id, p_status: status, p_notes: '' }),
      );
      reports.reload();
      stats.reload();
      audit.reload();
    } catch (x) {
      setErr(errorText(x, t));
    }
  }
  async function run(action: () => Promise<unknown>) {
    setErr('');
    setOk(false);
    try {
      await action();
      setOk(true);
      audit.reload();
    } catch (x) {
      setErr(errorText(x, t));
    }
  }
  async function targetId(username: string): Promise<string> {
    const id = await findUserId(username);
    if (!id) throw new Error('user_not_found');
    return id;
  }
  // The six branches always list, even before the database is set up.
  // A branch with an official-<slug> id lives on this device only.
  const branchChoices = guildOptions(guilds.data);
  const chosenBranch = branchChoices.find((g) => g.id === leaderGuild);
  const chosenAdmins = chosenBranch ? branchAdmins(chosenBranch.slug) : [];
  const [adminsTick, setAdminsTick] = useState(0);
  void adminsTick;
  const assignAdmiral = () =>
    run(async () => {
      if (!chosenBranch) throw new Error('user_not_found');
      if (chosenBranch.id.startsWith('official-')) {
        if (!findLocalMember(leaderUser)) throw new Error('local_user_not_found');
        setBranchAdmin(chosenBranch.slug, leaderUser, false);
        setAdminsTick((n) => n + 1);
        return;
      }
      await unwrap<null>(
        supabase.rpc('assign_guild_leader', {
          p_guild: leaderGuild,
          p_user: await targetId(leaderUser),
        }),
      );
    });
  const removeAdmiral = () =>
    run(async () => {
      if (!chosenBranch) throw new Error('user_not_found');
      if (chosenBranch.id.startsWith('official-')) {
        clearBranchAdmins(chosenBranch.slug);
        setAdminsTick((n) => n + 1);
        return;
      }
      await unwrap<null>(supabase.rpc('remove_guild_leader', { p_guild: leaderGuild }));
    });
  // Roles and ranks: database rows win when they exist; before that the
  // grant is kept on this device and shows in the member lists.
  const changeRole = (remove: boolean) =>
    run(async () => {
      if ((roles.data?.length ?? 0) > 0) {
        await unwrap<null>(
          supabase.rpc(remove ? 'revoke_role' : 'grant_role', {
            p_user: await targetId(roleUser),
            p_role_key: roleKey,
          }),
        );
        return;
      }
      if (!findLocalMember(roleUser)) throw new Error('local_user_not_found');
      setLocalRole(roleUser, roleKey, remove);
      await refresh();
    });
  const grantRole = () => changeRole(false);
  const revokeRole = () => changeRole(true);
  const onMember = (fn: (id: string) => Promise<unknown>) =>
    run(async () => {
      await fn(await targetId(member));
      kicks.reload();
      warnings.reload();
    });
  const makeAdmin = () =>
    onMember((id) => unwrap<null>(supabase.rpc('grant_role', { p_user: id, p_role_key: 'admin' })));
  const removeAdminRole = () =>
    onMember((id) =>
      unwrap<null>(supabase.rpc('revoke_role', { p_user: id, p_role_key: 'admin' })),
    );
  const assignRank = () =>
    run(async () => {
      if ((ranks.data?.length ?? 0) > 0) {
        await unwrap<null>(
          supabase.rpc('admin_assign_rank', {
            p_user: await targetId(member),
            p_rank: rankId,
            p_note: reason,
          }),
        );
        return;
      }
      if (!findLocalMember(member)) throw new Error('local_user_not_found');
      setLocalRank(member, rankId);
    });
  const kickNow = () =>
    onMember((id) =>
      unwrap<string>(
        supabase.rpc('ban_member', {
          p_user: id,
          p_kind: 'permanent',
          p_reason: reason || 'kick',
          p_hours: null,
        }),
      ),
    );
  const unban = () => onMember((id) => unwrap<null>(supabase.rpc('unban_member', { p_user: id })));
  const mute = () =>
    onMember((id) =>
      unwrap<string>(
        supabase.rpc('ban_member', {
          p_user: id,
          p_kind: 'mute',
          p_reason: reason || 'mute',
          p_hours: 24,
        }),
      ),
    );
  const tempBan = () =>
    onMember((id) =>
      unwrap<string>(
        supabase.rpc('ban_member', {
          p_user: id,
          p_kind: 'temporary',
          p_reason: reason || 'temp ban',
          p_hours: 24,
        }),
      ),
    );
  const money = (sign: number) =>
    onMember((id) =>
      unwrap<string>(
        supabase.rpc('admin_adjust_balance', {
          p_user: id,
          p_delta: sign * Math.abs(Number(amount) || 0),
          p_reason: reason || 'admin adjustment',
        }),
      ),
    );
  const warn = () =>
    onMember((id) => unwrap<string>(supabase.rpc('warn_member', { p_user: id, p_reason: reason })));
  const requestKick = () =>
    onMember((id) =>
      unwrap<string>(supabase.rpc('request_kick', { p_user: id, p_reason: reason })),
    );
  const setTitle = () =>
    onMember((id) =>
      unwrap<null>(supabase.rpc('set_member_title', { p_user: id, p_title: memberTitle })),
    );
  const setSalaryAmount = () =>
    onMember((id) =>
      unwrap<null>(
        supabase.rpc('set_member_salary', { p_user: id, p_amount: Number(salary) || 0 }),
      ),
    );
  const payOne = () => onMember((id) => unwrap<null>(supabase.rpc('pay_salary', { p_user: id })));
  const payAll = () =>
    run(async () => {
      const n = await unwrap<number>(supabase.rpc('pay_salaries'));
      setPaidCount(n);
    });
  const reviewKick = (id: string, approve: boolean) =>
    run(async () => {
      await unwrap<null>(
        supabase.rpc('review_kick_request', {
          p_id: id,
          p_approve: approve,
          p_note: notes[id] ?? '',
        }),
      );
      kicks.reload();
    });
  const removeBranchAdmin = () =>
    run(async () => {
      if (!chosenBranch) throw new Error('user_not_found');
      if (chosenBranch.id.startsWith('official-')) {
        setBranchAdmin(chosenBranch.slug, leaderUser, true);
        setAdminsTick((n) => n + 1);
        return;
      }
      await unwrap<null>(
        supabase.rpc('remove_guild_admin', {
          p_guild: leaderGuild,
          p_user: await targetId(leaderUser),
        }),
      );
    });
  const s = stats.data ?? undefined;
  const cards: Array<[string, number | undefined]> = [
    ['admin.totalMembers', s?.total_members],
    ['admin.activeMembers', s?.active_members],
    ['admin.newReports', s?.new_reports],
    ['admin.pendingRanks', s?.pending_rank_requests],
    ['admin.tx7d', s?.transactions_7d],
    ['admin.sanctions', s?.active_sanctions],
    ['admin.pendingKicks', kicks.data?.length],
  ];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('admin.title')}</h1>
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
              value={member}
              onChange={(e) => setMember(e.target.value)}
            />
            <input
              className="input"
              placeholder={t('admin.reason')}
              aria-label={t('admin.reason')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              className="btn btn-gold"
              disabled={!member.trim() || !reason.trim()}
              onClick={() => void warn()}
            >
              {t('admin.warn')}
            </button>
            {!isPresident && (
              <button
                className="btn btn-ghost"
                disabled={!member.trim() || !reason.trim()}
                onClick={() => void requestKick()}
              >
                {t('admin.requestKick')}
              </button>
            )}
            <button className="btn btn-ghost" disabled={!member.trim()} onClick={() => void mute()}>
              {t('admin.mute')}
            </button>
            <button
              className="btn btn-ghost"
              disabled={!member.trim()}
              onClick={() => void tempBan()}
            >
              {t('admin.tempBan')}
            </button>
          </div>
          {isPresident && (
            <>
              <div className="flex gap-2 flex-wrap">
                <button
                  className="btn btn-gold"
                  disabled={!member.trim()}
                  onClick={() => void makeAdmin()}
                >
                  {t('admin.makeAdmin')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={!member.trim()}
                  onClick={() => void removeAdminRole()}
                >
                  {t('admin.removeAdmin')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={!member.trim()}
                  onClick={() => void kickNow()}
                >
                  {t('admin.kick')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={!member.trim()}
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
                  {rankOptions(ranks.data).map((r) => (
                    <option key={r.id} value={r.id}>
                      {pickName(r, lang)}
                    </option>
                  ))}
                </select>
                <button
                  className="btn btn-gold"
                  disabled={!member.trim() || !rankId}
                  onClick={() => void assignRank()}
                >
                  {t('admin.assignRank')}
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  className="input"
                  inputMode="numeric"
                  placeholder={t('admin.amount')}
                  aria-label={t('admin.amount')}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <button
                  className="btn btn-gold"
                  disabled={!member.trim() || !amount}
                  onClick={() => void money(1)}
                >
                  {t('admin.addMoney')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={!member.trim() || !amount}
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
                  value={memberTitle}
                  onChange={(e) => setMemberTitle(e.target.value)}
                />
                <button
                  className="btn btn-gold"
                  disabled={!member.trim()}
                  onClick={() => void setTitle()}
                >
                  {t('admin.setTitle')}
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  className="input"
                  inputMode="numeric"
                  placeholder={t('admin.salary')}
                  aria-label={t('admin.salary')}
                  value={salary}
                  onChange={(e) => setSalary(e.target.value)}
                />
                <button
                  className="btn btn-gold"
                  disabled={!member.trim() || salary === ''}
                  onClick={() => void setSalaryAmount()}
                >
                  {t('admin.setSalary')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={!member.trim()}
                  onClick={() => void payOne()}
                >
                  {t('admin.paySalary')}
                </button>
              </div>
              <div className="flex gap-2 items-center flex-wrap">
                <button className="btn btn-gold" onClick={() => void payAll()}>
                  {t('admin.payAllSalaries')}
                </button>
                {paidCount !== null && (
                  <span className="ok">{t('admin.salariesPaid', { count: paidCount })}</span>
                )}
              </div>
            </>
          )}
        </section>
      )}
      {isAdmin && (
        <section className="card">
          <h2 className="font-semibold mb-2">{t('admin.kickRequests')}</h2>
          {kicks.data?.length === 0 && <p className="muted">{t('admin.noKickRequests')}</p>}
          <ul className="space-y-4">
            {kicks.data?.map((k) => (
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
                      value={notes[k.id] ?? ''}
                      onChange={(e) => setNotes((n) => ({ ...n, [k.id]: e.target.value }))}
                    />
                    <div className="flex gap-2">
                      <button className="btn btn-gold" onClick={() => void reviewKick(k.id, true)}>
                        {t('admin.approve')}
                      </button>
                      <button
                        className="btn btn-ghost"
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
          {warnings.data?.length === 0 && <p className="muted">{t('admin.noWarnings')}</p>}
          <ul className="space-y-1 text-sm">
            {warnings.data?.map((w) => (
              <li key={w.id}>
                <span className="muted">{fmtDate(w.created_at, lang)}</span> —{' '}
                {w.profiles?.anime_nickname} (@{w.profiles?.username}): {w.reason}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card">
        <h2 className="font-semibold mb-2">{t('admin.pendingRanks')}</h2>
        {reqs.data?.length === 0 && <p className="muted">{t('common.empty')}</p>}
        <ul className="space-y-4">
          {reqs.data?.map((r) => (
            <li key={r.id} className="space-y-2">
              <p>
                {r.profiles?.anime_nickname} (@{r.profiles?.username}) →{' '}
                <strong>{pickName(r.rank_definitions, lang)}</strong>
              </p>
              <p className="muted text-sm">{r.reason}</p>
              <input
                className="input"
                placeholder={t('admin.reviewNote')}
                value={notes[r.id] ?? ''}
                onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
              />
              <div className="flex gap-2">
                <button className="btn btn-gold" onClick={() => void review(r.id, true)}>
                  {t('admin.approve')}
                </button>
                <button className="btn btn-ghost" onClick={() => void review(r.id, false)}>
                  {t('admin.reject')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
      {(can('guilds.manage_members') || isAdmin) && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t('admin.branchAdmins')}</h2>
          <select
            className="input"
            aria-label={t('admin.guild')}
            value={leaderGuild}
            onChange={(e) => setLeaderGuild(e.target.value)}
          >
            <option value="">{t('admin.guild')}</option>
            {branchChoices.map((g) => (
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
                    aria-label={`${t('admin.removeBranchAdmin')} ${name}`}
                    onClick={() => {
                      setBranchAdmin(chosenBranch.slug, name, true);
                      setAdminsTick((n) => n + 1);
                    }}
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
            value={leaderUser}
            onChange={(e) => setLeaderUser(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              className="btn btn-gold"
              disabled={!leaderGuild || !leaderUser.trim()}
              onClick={() => void assignAdmiral()}
            >
              {t('admin.addBranchAdmin')}
            </button>
            <button
              className="btn btn-ghost"
              disabled={!leaderGuild || !leaderUser.trim()}
              onClick={() => void removeBranchAdmin()}
            >
              {t('admin.removeBranchAdmin')}
            </button>
            <button
              className="btn btn-ghost"
              disabled={!leaderGuild}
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
            {roleOptions(roles.data).filter((r) => r.key !== 'founder' && r.key !== 'president').map((r) => (
              <option key={r.id} value={r.key}>
                {pickName(r, lang)}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button
              className="btn btn-gold"
              disabled={!roleKey || !roleUser.trim()}
              onClick={() => void grantRole()}
            >
              {t('admin.grant')}
            </button>
            <button
              className="btn btn-ghost"
              disabled={!roleKey || !roleUser.trim()}
              onClick={() => void revokeRole()}
            >
              {t('admin.revoke')}
            </button>
          </div>
        </section>
      )}
      {can('reports.view') && (
        <section className="card">
          <h2 className="font-semibold mb-2">{t('admin.reports')}</h2>
          {reports.data?.length === 0 && <p className="muted">{t('common.empty')}</p>}
          <ul className="space-y-3">
            {reports.data?.map((r) => (
              <li key={r.id}>
                <p className="text-sm muted">
                  {fmtDate(r.created_at, lang)} · {r.category}
                </p>
                <p className="whitespace-pre-wrap">{r.description}</p>
                {can('reports.manage') && (
                  <select
                    className="input mt-1"
                    aria-label={t('admin.setStatus')}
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
      {can('audit.view') && (
        <section className="card">
          <h2 className="font-semibold mb-2">{t('admin.audit')}</h2>
          <ul className="space-y-1 text-sm">
            {audit.data?.map((a) => (
              <li key={a.id}>
                <span className="muted">{fmtDate(a.created_at, lang)}</span> — {a.action}{' '}
                {a.target_type ?? ''}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
