import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import CopyName from '../components/CopyName';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import AdminFrame from '../components/AdminFrame';
import TalkButton from '../components/TalkButton';
import { useQuery } from '../hooks/useQuery';
import { fmtDay, fmtNumber } from '../lib/format';
import { useAuth } from '../features/auth/AuthContext';
import type { Rank } from '../types/models';
import { guildDisplayName, officialGuildName } from '../lib/guilds';
import { localAccounts, nameKey } from '../lib/localAccounts';
import { loadProgress } from '../lib/progress';
import {
  displayRankName,
  isBranchAdmin,
  localRankFor,
  localReports,
  localRolesFor,
} from '../lib/localAdmin';
import { HIERARCHY } from '../lib/roles';
import { topPositionName } from '../lib/hierarchy';

interface P {
  id: string;
  username: string;
  anime_nickname: string;
  title?: string;
  salary?: number;
  bio: string;
  contact?: string;
  avatar_url: string | null;
  joined_at: string;
  pending_guild_slug?: string | null;
  guilds: { name: string } | null;
  rank_definitions: Rank | null;
}
interface H {
  id: string;
  created_at: string;
  rank_definitions: Rank | null;
}

export default function ProfilePage() {
  const { username = '' } = useParams();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { profile, isAdmin } = useAuth();
  const [kickMsg, setKickMsg] = useState('');
  const q = useQuery(`profile:${username}`, async () => {
    const local = localAccounts().find((a) => nameKey(a.username) === nameKey(username));
    const localView = local
      ? {
          p: {
            id: local.id,
            username: local.username,
            anime_nickname: local.nickname || local.username,
            title: local.president
              ? '👑'
              : isBranchAdmin(local.username, local.guildSlug) ||
                  localRolesFor(local.username).length > 0
                ? '🛡️'
                : '',
            bio: local.bio,
            contact: local.contact,
            avatar_url: (local as { avatar?: string }).avatar ?? null,
            joined_at: local.joinedAt,
            pending_guild_slug: local.guildSlug,
            guilds: local.guildSlug ? { name: officialGuildName(local.guildSlug) } : null,
            rank_definitions: localRankFor(local.username),
          } as P,
          hist: [] as H[],
          wallet: local.id === profile?.id ? { balance: loadProgress(local.id).balance } : null,
          position: HIERARCHY.find((h) => h.key === localRolesFor(local.username)[0])?.name_ar ?? '',
          reports: localReports().filter(
            (r) => r.reported === local.username && r.status !== 'closed' && r.status !== 'rejected',
          ).length,
        }
      : null;
    const like = username.replace(/[_%\\]/g, (c) => '\\' + c);
    // title/salary arrive with the president/admin migration; fall back without them.
    const p = await unwrap<P>(
      supabase
        .from('profiles')
        .select(
          'id, username, anime_nickname, title, bio, avatar_url, joined_at, pending_guild_slug, guilds(name), rank_definitions(*)',
        )
        .ilike('username', like)
        .single(),
    ).catch(() =>
      unwrap<P>(
        supabase
          .from('profiles')
          .select(
            'id, username, anime_nickname, bio, avatar_url, joined_at, guilds(name), rank_definitions(*)',
          )
          .ilike('username', like)
          .single(),
      ).catch(() => null),
    );
    if (!p) {
      if (localView) return localView;
      throw new Error('not_found');
    }
    const hist = await unwrap<H[]>(
      supabase
        .from('rank_history')
        .select('id, created_at, rank_definitions!rank_history_to_rank_id_fkey(*)')
        .eq('user_id', p.id)
        .order('created_at', { ascending: false }),
    ).catch(() => [] as H[]);
    const wallet =
      p.id === profile?.id
        ? await unwrap<{ balance: number }>(
            supabase.from('wallets').select('balance').eq('user_id', p.id).single(),
          ).catch(() => ({ balance: loadProgress(p.id).balance }))
        : null;
    const reports = await unwrap<number>(supabase.rpc('report_count', { p_user: p.id })).catch(
      () =>
        localReports().filter(
          (r) => r.reported === p.username && r.status !== 'closed' && r.status !== 'rejected',
        ).length,
    );
    const roleRows = await unwrap<
      Array<{ roles: { key: string; name_ar: string; name_en: string; level: number } | null }>
    >(
      supabase.from('user_roles').select('roles(key, name_ar, name_en, level)').eq('user_id', p.id),
    ).catch(() => []);
    // Plain admin is a permission, not a title to show on a profile, and
    // the protected programmers show as «المبرمجين», never president.
    const topRole = roleRows
      .map((r) => r.roles)
      .filter((r) => r && r.key !== 'admin')
      .sort((a, b) => (a!.level ?? 99) - (b!.level ?? 99))[0];
    const roleName = topRole
      ? ['founder', 'president', 'vice_founder'].includes(topRole.key)
        ? lang === 'ar'
          ? 'المبرمجين'
          : 'Programmers'
        : lang === 'ar'
          ? topRole.name_ar
          : topRole.name_en
      : '';
    const seatRows = await unwrap<Array<{ guild_slug: string; position_key: string }>>(
      supabase.from('guild_positions').select('guild_slug, position_key').eq('user_id', p.id),
    ).catch(() => []);
    const isProgrammer = roleRows.some(
      (r) => r.roles && ['founder', 'president', 'vice_founder'].includes(r.roles.key),
    );
    const position = isProgrammer ? roleName : topPositionName(seatRows, lang) || roleName;
    const { data: contact } = await supabase.rpc('get_profile_contact', { p_user: p.id });
    if (typeof contact === 'string' && contact) p.contact = contact;
    return { p, hist, wallet, reports, position };
  });
  if (q.loading) return <p className="muted">{t('common.loading')}</p>;
  if (!q.data) return <p className="error">{t('profile.notFound')}</p>;
  const { p, hist, wallet, reports, position } = q.data;
  async function kick() {
    const reason = window.prompt(lang === 'ar' ? 'سبب الطرد؟' : 'Kick reason?')?.trim();
    if (!reason) return;
    const { error } = await supabase.rpc('ban_member', {
      p_user: p.id,
      p_kind: 'permanent',
      p_reason: reason,
      p_hours: null,
    });
    setKickMsg(
      error
        ? lang === 'ar'
          ? 'مش تقدر تطرد اللي أعلى منك أو زيك.'
          : 'You cannot kick someone at or above your rank.'
        : lang === 'ar'
          ? 'اتطرد ✅'
          : 'Kicked ✅',
    );
  }
  return (
    <div className="space-y-4 max-w-2xl">
      <div className="card flex gap-4 items-center">
        <AdminFrame username={p.username}>
          {p.avatar_url ? (
            <img src={p.avatar_url} alt="" className="w-20 h-20 shrink-0 rounded-full object-cover" />
          ) : (
            <div className="w-20 h-20 shrink-0 rounded-full bg-[var(--surface-2)] grid place-items-center brand text-2xl">
              {[...p.anime_nickname][0] ?? '👑'}
            </div>
          )}
        </AdminFrame>
        <div>
          <h1 className="text-2xl font-semibold">
            <CopyName text={p.anime_nickname} />
          </h1>
          <p className="muted">
            <CopyName text={p.username}>@{p.username}</CopyName>
          </p>
          <p>
            <span className="brand">
              {guildDisplayName(p.guilds?.name ?? officialGuildName(p.pending_guild_slug))}
            </span>{' '}
            {position !== 'المبرمجين' && position !== 'Programmers' ? ` · ${displayRankName(p.rank_definitions, lang)}` : ''}
          </p>
          {position && (
            <p className="mt-1">
              <span className="badge">👑 {t('profile.position')}: {position}</span>
            </p>
          )}
          {p.title && (
            <p className="mt-1">
              <span className="badge title-badge">{p.title}</span>
            </p>
          )}
        </div>
      </div>
      <div className="card">
        <p className="muted text-sm">{t('profile.bio')}</p>
        <p className="whitespace-pre-wrap">{p.bio || '—'}</p>
      </div>
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <p>
          🚩 {t('profile.reportsCount')}: <b>{fmtNumber(reports ?? 0, lang)}</b>
        </p>
        {profile && isAdmin && profile.id !== p.id ? (
          <Link className="btn btn-ghost" to={`/reports?user=${encodeURIComponent(p.username)}`}>
            🚩 {t('profile.report')}
          </Link>
        ) : profile?.id === p.id && (reports ?? 0) > 0 ? (
          <Link className="btn btn-gold" to="/shop">
            ⚠️ {lang === 'ar' ? 'مراجعة البلاغ' : 'Report review'}
          </Link>
        ) : null}
      </div>
      {profile && isAdmin && profile.id !== p.id && (
        <div className="card flex flex-wrap items-center justify-between gap-3">
          <p>
            {lang === 'ar'
              ? 'الأعلى رتبة يقدر يطرد الأقل منه.'
              : 'Higher ranks can kick lower ranks.'}
          </p>
          <button className="btn btn-ghost" onClick={() => void kick()}>
            🚪 {lang === 'ar' ? 'طرد' : 'Kick'}
          </button>
          {kickMsg && <p className="w-full muted">{kickMsg}</p>}
        </div>
      )}
      {!p.contact && profile && profile.id !== p.id && (
        <div className="card"><TalkButton userId={p.id} username={p.username} hasContact={true} /></div>
      )}
      {p.contact && (
        <div className="card flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="muted text-sm">{t('profile.contact')}</p>
            <p dir="ltr">{p.contact}</p>
          </div>
          {/^[+\d][\d\s-]{6,}$/.test(p.contact.trim()) ? (
            <a
              className="btn btn-gold"
              href={`https://wa.me/${p.contact.replace(/\D/g, '')}`}
              target="_blank"
              rel="noreferrer"
            >
              {t('support.openWhatsapp')}
            </a>
          ) : /^@?[a-z0-9._]{3,35}$/i.test(p.contact.trim()) ? (
            <a
              className="btn btn-gold"
              href={`https://wa.me/${p.contact.trim().replace(/^@/, '').toLowerCase()}`}
              target="_blank"
              rel="noreferrer"
            >
              {t('support.openWhatsapp')}
            </a>
          ) : null}
        </div>
      )}
      <div className="card">
        <p className="muted text-sm">{t('profile.joined')}</p>
        <p>{fmtDay(p.joined_at, lang)}</p>
      </div>
      {wallet && (
        <div className="card">
          <p className="muted text-sm">{t('profile.balance')}</p>
          <p>{fmtNumber(wallet.balance, lang)}</p>
        </div>
      )}
      <div className="card">
        <p className="font-semibold mb-2">{t('profile.rankHistory')}</p>
        {hist.length === 0 ? (
          <p className="muted">{t('common.empty')}</p>
        ) : (
          <ul className="space-y-1">
            {hist.map((h) => (
              <li key={h.id}>
                {displayRankName(h.rank_definitions, lang)}{' '}
                <span className="muted text-sm">— {fmtDay(h.created_at, lang)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
