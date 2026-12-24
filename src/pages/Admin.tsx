import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { errorText } from '../lib/errors';
import { findUserId } from '../lib/members';
import { fmtDate, fmtNumber, pickName } from '../lib/format';
import type { Guild, Rank } from '../types/models';

interface Stats { total_members: number; active_members: number; new_reports: number; pending_rank_requests: number; transactions_7d: number; active_sanctions: number }
interface PendingReq { id: string; reason: string; created_at: string; profiles: { username: string; anime_nickname: string } | null; rank_definitions: Rank | null }
interface ReportRow { id: string; category: string; description: string; status: string; created_at: string }
interface AuditRow { id: string; action: string; target_type: string | null; created_at: string; details: unknown }

interface RoleRow { id: string; key: string; name_en: string; name_ar: string; level: number }

const REPORT_STATUSES = ['new', 'under_review', 'accepted', 'rejected', 'closed'];

export default function Admin() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { can } = useAuth();
  const [leaderGuild, setLeaderGuild] = useState('');
  const [leaderUser, setLeaderUser] = useState('');
  const [roleUser, setRoleUser] = useState('');
  const [roleKey, setRoleKey] = useState('');
  const [ok, setOk] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const stats = useQuery(`admin-stats:${can('members.view')}`, async () =>
    can('members.view') ? unwrap<Stats>(supabase.rpc('admin_dashboard_stats')) : null);
  const guilds = useQuery('admin-guilds', () => unwrap<Guild[]>(supabase.from('guilds').select('*').eq('is_archived', false).order('name')));
  const roles = useQuery('admin-roles', () => unwrap<RoleRow[]>(supabase.from('roles').select('*').gt('level', 0).order('level')));
  const reqs = useQuery(`admin-reqs:${can('ranks.approve_requests')}`, () =>
    unwrap<PendingReq[]>(supabase.from('rank_requests').select('id, reason, created_at, profiles!rank_requests_user_id_fkey(username, anime_nickname), rank_definitions(*)').eq('status', 'pending').order('created_at')));
  const reports = useQuery(`admin-reports:${can('reports.view')}`, async () =>
    can('reports.view') ? unwrap<ReportRow[]>(supabase.from('reports').select('id, category, description, status, created_at').order('created_at', { ascending: false }).limit(20)) : []);
  const audit = useQuery(`admin-audit:${can('audit.view')}`, async () =>
    can('audit.view') ? unwrap<AuditRow[]>(supabase.from('administration_audit_logs').select('id, action, target_type, created_at, details').order('created_at', { ascending: false }).limit(20)) : []);

  async function review(id: string, approve: boolean) {
    setErr('');
    try {
      await unwrap<null>(supabase.rpc('review_rank_request', { p_request_id: id, p_approve: approve, p_note: notes[id] ?? '' }));
      reqs.reload(); stats.reload(); audit.reload();
    } catch (x) { setErr(errorText(x, t)); }
  }
  async function setStatus(id: string, status: string) {
    setErr('');
    try {
      await unwrap<null>(supabase.rpc('update_report', { p_id: id, p_status: status, p_notes: '' }));
      reports.reload(); stats.reload(); audit.reload();
    } catch (x) { setErr(errorText(x, t)); }
  }
  async function run(action: () => Promise<unknown>) {
    setErr(''); setOk(false);
    try { await action(); setOk(true); audit.reload(); } catch (x) { setErr(errorText(x, t)); }
  }
  async function targetId(username: string): Promise<string> {
    const id = await findUserId(username);
    if (!id) throw new Error('user_not_found');
    return id;
  }
  const assignAdmiral = () => run(async () => {
    await unwrap<null>(supabase.rpc('assign_guild_leader', { p_guild: leaderGuild, p_user: await targetId(leaderUser) }));
  });
  const removeAdmiral = () => run(async () => {
    await unwrap<null>(supabase.rpc('remove_guild_leader', { p_guild: leaderGuild }));
  });
  const grantRole = () => run(async () => {
    await unwrap<null>(supabase.rpc('grant_role', { p_user: await targetId(roleUser), p_role_key: roleKey }));
  });
  const revokeRole = () => run(async () => {
    await unwrap<null>(supabase.rpc('revoke_role', { p_user: await targetId(roleUser), p_role_key: roleKey }));
  });
  const s = stats.data ?? undefined;
  const cards: Array<[string, number | undefined]> = [
    ['admin.totalMembers', s?.total_members], ['admin.activeMembers', s?.active_members], ['admin.newReports', s?.new_reports],
    ['admin.pendingRanks', s?.pending_rank_requests], ['admin.tx7d', s?.transactions_7d], ['admin.sanctions', s?.active_sanctions],
  ];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('admin.title')}</h1>
      {err && <p className="error" role="alert">{err}</p>}
      {ok && <p className="ok" role="status">{t('admin.done')}</p>}
      {can('members.view') && <div className="grid gap-3 grid-cols-2 lg:grid-cols-3">
        {cards.map(([k, v]) => (
          <div key={k} className="card"><p className="muted text-sm">{t(k)}</p><p className="text-2xl">{v === undefined ? '…' : fmtNumber(v, lang)}</p></div>
        ))}
      </div>}
      <section className="card">
        <h2 className="font-semibold mb-2">{t('admin.pendingRanks')}</h2>
        {reqs.data?.length === 0 && <p className="muted">{t('common.empty')}</p>}
        <ul className="space-y-4">
          {reqs.data?.map((r) => (
            <li key={r.id} className="space-y-2">
              <p>{r.profiles?.anime_nickname} (@{r.profiles?.username}) → <strong>{pickName(r.rank_definitions, lang)}</strong></p>
              <p className="muted text-sm">{r.reason}</p>
              <input className="input" placeholder={t('admin.reviewNote')} value={notes[r.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))} />
              <div className="flex gap-2">
                <button className="btn btn-gold" onClick={() => void review(r.id, true)}>{t('admin.approve')}</button>
                <button className="btn btn-ghost" onClick={() => void review(r.id, false)}>{t('admin.reject')}</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
      {can('guilds.manage_members') && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t('admin.leaders')}</h2>
          <select className="input" aria-label={t('admin.guild')} value={leaderGuild} onChange={(e) => setLeaderGuild(e.target.value)}>
            <option value="">{t('admin.guild')}</option>
            {guilds.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <input className="input" placeholder={t('admin.username')} aria-label={t('admin.username')} value={leaderUser} onChange={(e) => setLeaderUser(e.target.value)} />
          <div className="flex gap-2">
            <button className="btn btn-gold" disabled={!leaderGuild || !leaderUser.trim()} onClick={() => void assignAdmiral()}>{t('admin.assignAdmiral')}</button>
            <button className="btn btn-ghost" disabled={!leaderGuild} onClick={() => void removeAdmiral()}>{t('admin.removeAdmiral')}</button>
          </div>
        </section>
      )}
      {can('settings.manage') && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t('admin.roles')}</h2>
          <input className="input" placeholder={t('admin.username')} aria-label={t('admin.username')} value={roleUser} onChange={(e) => setRoleUser(e.target.value)} />
          <select className="input" aria-label={t('admin.role')} value={roleKey} onChange={(e) => setRoleKey(e.target.value)}>
            <option value="">{t('admin.role')}</option>
            {roles.data?.map((r) => <option key={r.id} value={r.key}>{pickName(r, lang)}</option>)}
          </select>
          <div className="flex gap-2">
            <button className="btn btn-gold" disabled={!roleKey || !roleUser.trim()} onClick={() => void grantRole()}>{t('admin.grant')}</button>
            <button className="btn btn-ghost" disabled={!roleKey || !roleUser.trim()} onClick={() => void revokeRole()}>{t('admin.revoke')}</button>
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
                <p className="text-sm muted">{fmtDate(r.created_at, lang)} · {r.category}</p>
                <p className="whitespace-pre-wrap">{r.description}</p>
                {can('reports.manage') && (
                  <select className="input mt-1" aria-label={t('admin.setStatus')} value={r.status} onChange={(e) => void setStatus(r.id, e.target.value)}>
                    {REPORT_STATUSES.map((st) => <option key={st} value={st}>{t(`status.${st}`)}</option>)}
                  </select>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {can('audit.view') && (
        <section className="card">
          <h2 className="font-semibold mb-2">{t('admin.audit')}</h2>
          <ul className="space-y-1 text-sm">
            {audit.data?.map((a) => <li key={a.id}><span className="muted">{fmtDate(a.created_at, lang)}</span> — {a.action} {a.target_type ?? ''}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
