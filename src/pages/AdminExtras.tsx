import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { errorText } from '../lib/errors';
import { fmtDate } from '../lib/format';
import type { Contact, Guild } from '../types/models';
import { guildDisplayName, guildOptions } from '../lib/guilds';
import { findUserId } from '../lib/members';

// Contacts, WhatsApp join links, the unified sanctions log and guild editing.
export default function AdminExtras() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { can } = useAuth();
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const [draft, setDraft] = useState<Record<string, Partial<Contact>>>({});
  const [links, setLinks] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem('ak-whatsapp-links') ?? '{}') as Record<string, string>; }
    catch { return {}; }
  });
  const [memberName, setMemberName] = useState('');
  const [memberGuild, setMemberGuild] = useState('');

  const contacts = useQuery('admin-contacts', async () => {
    try {
      return await unwrap<Contact[]>(supabase.from('support_contacts').select('*').order('sort_order'));
    } catch { return [] as Contact[]; }
  });
  const guilds = useQuery('admin-extras-guilds', async () => {
    try {
      return await unwrap<Guild[]>(supabase.from('guilds').select('*').order('name'));
    } catch { return [] as Guild[]; }
  });
  const sanctions = useQuery('admin-sanctions', async () => {
    const rows: { at: string; text: string }[] = [];
    try {
      const warnings = await unwrap<{ reason: string; created_at: string; profiles: { username: string } | null }[]>(
        supabase.from('warnings').select('reason, created_at, profiles!warnings_user_id_fkey(username)')
          .order('created_at', { ascending: false }).limit(20));
      for (const w of warnings) rows.push({ at: w.created_at, text: `⚠️ @${w.profiles?.username ?? ''}: ${w.reason}` });
    } catch { /* table not there yet */ }
    try {
      const bans = await unwrap<{ kind: string; reason: string; starts_at: string; profiles: { username: string } | null }[]>(
        supabase.from('bans').select('kind, reason, starts_at, profiles!bans_user_id_fkey(username)')
          .order('starts_at', { ascending: false }).limit(20));
      for (const b of bans) rows.push({ at: b.starts_at, text: `⛔ ${b.kind} @${b.profiles?.username ?? ''}: ${b.reason}` });
    } catch { /* table not there yet */ }
    return rows.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
  });

  async function run(action: () => Promise<unknown>) {
    setErr(''); setOk(false);
    try { await action(); setOk(true); } catch (x) { setErr(errorText(x, t)); }
  }

  const saveContact = (c: Contact) => run(async () => {
    const d = draft[c.id] ?? {};
    await unwrap<null>(supabase.from('support_contacts').update({
      label_ar: d.label_ar ?? c.label_ar,
      label_en: d.label_en ?? c.label_en,
      value: d.value ?? c.value,
      url: (d.url ?? c.url) || null,
    }).eq('id', c.id));
    contacts.reload();
  });

  const saveLink = (slug: string) => run(async () => {
    const next = { ...links, [slug]: links[slug] ?? '' };
    setLinks(next);
    try { localStorage.setItem('ak-whatsapp-links', JSON.stringify(next)); } catch { /* ignore */ }
    const guild = (guilds.data ?? []).find((g) => g.slug === slug);
    if (guild) {
      await supabase.from('guilds').update({ whatsapp_url: next[slug] || null }).eq('id', guild.id)
        .then(() => undefined, () => undefined);
    }
  });

  const moveMember = () => run(async () => {
    const id = await findUserId(memberName);
    if (!id) throw new Error('user_not_found');
    await unwrap<null>(supabase.rpc('admin_update_member', {
      p_user: id, p_nickname: '', p_guild: memberGuild || null,
    }));
  });

  const archiveGuild = (g: Guild) => run(async () => {
    await unwrap<null>(supabase.from('guilds').update({ is_archived: !g.is_archived }).eq('id', g.id));
    guilds.reload();
  });

  if (!can('members.view')) return null;
  return (
    <>
      {err && <p className="error" role="alert">{err}</p>}
      {ok && <p className="ok" role="status">{t('admin.done')}</p>}

      <section className="card space-y-3">
        <h2 className="font-semibold">{t('admin.sanctionsLog')}</h2>
        {sanctions.data?.length === 0 && <p className="muted">{t('common.empty')}</p>}
        <ul className="space-y-1 text-sm">
          {sanctions.data?.map((s, i) => (
            <li key={i}><span className="muted">{fmtDate(s.at, lang)}</span> — {s.text}</li>
          ))}
        </ul>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">{t('admin.whatsappLinks')}</h2>
        <p className="muted text-sm">{t('admin.whatsappNote')}</p>
        {guildOptions(guilds.data).map((g) => (
          <div key={g.slug} className="flex gap-2 flex-wrap items-center">
            <span className="brand min-w-40" dir="ltr">{guildDisplayName(g.name)}</span>
            <input className="input flex-1 min-w-52" dir="ltr" placeholder="https://chat.whatsapp.com/..."
              aria-label={g.name} value={links[g.slug] ?? ''}
              onChange={(e) => setLinks((l) => ({ ...l, [g.slug]: e.target.value }))} />
            <button className="btn btn-gold" onClick={() => void saveLink(g.slug)}>{t('common.save')}</button>
          </div>
        ))}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">{t('admin.contacts')}</h2>
        {contacts.data?.length === 0 && <p className="muted">{t('common.empty')}</p>}
        {contacts.data?.map((c) => (
          <div key={c.id} className="grid gap-2 sm:grid-cols-4 items-end">
            <input className="input" aria-label={t('admin.contactLabel')} defaultValue={c.label_ar}
              onChange={(e) => setDraft((d) => ({ ...d, [c.id]: { ...d[c.id], label_ar: e.target.value } }))} />
            <input className="input" aria-label={t('admin.contactLabel')} defaultValue={c.label_en} dir="ltr"
              onChange={(e) => setDraft((d) => ({ ...d, [c.id]: { ...d[c.id], label_en: e.target.value } }))} />
            <input className="input" aria-label={t('admin.contactValue')} defaultValue={c.value} dir="ltr"
              onChange={(e) => setDraft((d) => ({ ...d, [c.id]: { ...d[c.id], value: e.target.value } }))} />
            <button className="btn btn-gold" onClick={() => void saveContact(c)}>{t('common.save')}</button>
          </div>
        ))}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">{t('admin.memberGuild')}</h2>
        <div className="flex gap-2 flex-wrap">
          <input className="input flex-1 min-w-44" placeholder={t('admin.username')} aria-label={t('admin.username')}
            value={memberName} onChange={(e) => setMemberName(e.target.value)} />
          <select className="input flex-1 min-w-44" aria-label={t('admin.guild')} value={memberGuild}
            onChange={(e) => setMemberGuild(e.target.value)}>
            <option value="">{t('admin.guild')}</option>
            {(guilds.data ?? []).filter((g) => !g.is_archived).map((g) => (
              <option key={g.id} value={g.id}>{guildDisplayName(g.name)}</option>
            ))}
          </select>
          <button className="btn btn-gold" disabled={!memberName.trim() || !memberGuild}
            onClick={() => void moveMember()}>{t('admin.move')}</button>
        </div>
        <h3 className="font-semibold pt-2">{t('admin.guildArchive')}</h3>
        <ul className="space-y-1 text-sm">
          {(guilds.data ?? []).map((g) => (
            <li key={g.id} className="flex justify-between gap-2 items-center">
              <span dir="ltr">{guildDisplayName(g.name)}{g.is_archived ? ' (archived)' : ''}</span>
              <button className="btn btn-ghost" onClick={() => void archiveGuild(g)}>
                {g.is_archived ? t('admin.unarchive') : t('news.archive')}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
