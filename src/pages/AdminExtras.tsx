import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { errorText, isBackendDown } from '../lib/errors';
import { fmtDate } from '../lib/format';
import type { Contact, Guild } from '../types/models';
import { GUILD_FLAGS, guildDisplayName, guildOptions } from '../lib/guilds';
import {
  appendLocalAudit,
  findLocalMember,
  isGuildArchived,
  localContacts,
  localSanctions,
  saveLocalContact,
  setGuildArchived,
  validWhatsappLink,
} from '../lib/localAdmin';
import { updateLocalAccount } from '../lib/localAccounts';
import { findUserId } from '../lib/members';
import {
  POSITION_GROUPS,
  fetchDbHolders,
  holdersFor,
  localHolders,
  positionByKey,
  setHolder,
  type PositionHolders,
} from '../lib/hierarchy';
import { OFFICIAL_GUILDS } from '../lib/guilds';

// Contacts, WhatsApp join links, the unified sanctions log and guild editing.
export default function AdminExtras() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { can, isPresident, profile, roleKeys } = useAuth();
  const actor = profile?.username ?? '';
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localTick, setLocalTick] = useState(0);
  void localTick;
  const feedbackRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Record<string, Partial<Contact>>>({});
  // Shop service requests only the top four seats carry out.
  const [canShopRequests, setCanShopRequests] = useState(
    (roleKeys ?? []).some((k) =>
      ['kingdom_founder', 'vice_kingdom_founder', 'founder', 'vice_founder',
       'emperor', 'vice_emperor', 'president'].includes(k),
    ),
  );
  // The two protected admins manage requests too; the server knows who they are.
  useEffect(() => {
    void supabase.rpc('can_manage_shop_requests').then(({ data }) => {
      if (data === true) setCanShopRequests(true);
    });
  }, []);
  const [shopRequests, setShopRequests] = useState<Array<{
    id: string; item_key: string; price: number; detail: string | null;
    created_at: string; profiles: { username: string } | null;
  }>>([]);
  const [shopTick, setShopTick] = useState(0);
  useEffect(() => {
    if (!canShopRequests) return;
    void supabase
      .from('shop_requests')
      .select('id, item_key, price, detail, created_at, profiles(username)')
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (data) {
          setShopRequests(
            (data as unknown as Array<Record<string, unknown>>).map((r) => ({
              id: String(r.id), item_key: String(r.item_key), price: Number(r.price),
              detail: (r.detail as string | null) ?? null,
              created_at: String(r.created_at),
              profiles: Array.isArray(r.profiles)
                ? ((r.profiles[0] as { username: string } | undefined) ?? null)
                : ((r.profiles as { username: string } | null) ?? null),
            })),
          );
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canShopRequests, shopTick]);
  async function handleShopRequest(id: string, status: 'done' | 'rejected') {
    const { error } = await supabase.rpc('handle_shop_request', { p_id: id, p_status: status });
    if (error) { setErr(errorText(error.message, t)); return; }
    setOk(true);
    setShopTick((n) => n + 1);
  }
  const [newContact, setNewContact] = useState({ label_ar: '', label_en: '', value: '', url: '' });
  const [links, setLinks] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('ak-whatsapp-links') ?? '{}') as Record<
        string,
        string
      >;
    } catch {
      return {};
    }
  });
  const [groupLinks, setGroupLinks] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('ak-group-links') ?? '{}') as Record<string, string>;
    } catch {
      return {};
    }
  });
  const [memberName, setMemberName] = useState('');
  const [memberGuild, setMemberGuild] = useState('');

  useEffect(() => {
    if (err || ok) feedbackRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [err, ok]);

  const contacts = useQuery('admin-contacts', async () => {
    try {
      return await unwrap<Contact[]>(
        supabase.from('support_contacts').select('*').order('sort_order'),
      );
    } catch {
      return [] as Contact[];
    }
  });
  const guilds = useQuery('admin-extras-guilds', async () => {
    try {
      return await unwrap<Guild[]>(supabase.from('guilds').select('*').order('name'));
    } catch {
      return [] as Guild[];
    }
  });
  const sanctions = useQuery('admin-sanctions', async () => {
    const rows: { at: string; text: string }[] = [];
    try {
      const warnings = await unwrap<
        { reason: string; created_at: string; profiles: { username: string } | null }[]
      >(
        supabase
          .from('warnings')
          .select('reason, created_at, profiles!warnings_user_id_fkey(username)')
          .order('created_at', { ascending: false })
          .limit(20),
      );
      for (const w of warnings)
        rows.push({ at: w.created_at, text: `⚠️ @${w.profiles?.username ?? ''}: ${w.reason}` });
    } catch {
      /* table not there yet */
    }
    try {
      const bans = await unwrap<
        { kind: string; reason: string; starts_at: string; profiles: { username: string } | null }[]
      >(
        supabase
          .from('bans')
          .select('kind, reason, starts_at, profiles!bans_user_id_fkey(username)')
          .order('starts_at', { ascending: false })
          .limit(20),
      );
      for (const b of bans)
        rows.push({
          at: b.starts_at,
          text: `⛔ ${b.kind} @${b.profiles?.username ?? ''}: ${b.reason}`,
        });
    } catch {
      /* table not there yet */
    }
    return rows.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
  });

  // A link already saved in the database shows in the box until the
  // president replaces it with one kept on this device.
  useEffect(() => {
    const fromDb = (guilds.data ?? []) as Array<Guild & { whatsapp_url?: string | null }>;
    if (fromDb.length === 0) return;
    setLinks((current) => {
      const next = { ...current };
      let changed = false;
      for (const g of fromDb) {
        if (!next[g.slug]?.trim() && g.whatsapp_url) {
          next[g.slug] = g.whatsapp_url;
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [guilds.data]);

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
    } catch (x) {
      setErr(errorText(x, t));
    } finally {
      setBusy(false);
    }
  }

  const shownContacts: Contact[] = [
    ...(contacts.data ?? []),
    ...localContacts().filter((c) => !(contacts.data ?? []).some((d) => d.id === c.id)),
  ];

  const saveContact = (c: Contact) =>
    run(async () => {
      const d = draft[c.id] ?? {};
      const next: Contact = {
        ...c,
        label_ar: d.label_ar ?? c.label_ar,
        label_en: d.label_en ?? c.label_en,
        value: d.value ?? c.value,
        url: (d.url ?? c.url) || null,
      };
      if (c.id.startsWith('local-contact-')) {
        saveLocalContact(next, actor);
        return;
      }
      try {
        await unwrap<null>(
          supabase
            .from('support_contacts')
            .update({
              label_ar: next.label_ar,
              label_en: next.label_en,
              value: next.value,
              url: next.url,
            })
            .eq('id', c.id),
        );
        contacts.reload();
      } catch (x) {
        if (!isBackendDown(x)) throw x;
        saveLocalContact({ ...next, id: undefined }, actor);
      }
    });

  const addContact = () =>
    run(async () => {
      saveLocalContact(newContact, actor);
      setNewContact({ label_ar: '', label_en: '', value: '', url: '' });
    });

  const saveLink = (slug: string) =>
    run(async () => {
      const value = (links[slug] ?? '').trim();
      if (!validWhatsappLink(value)) throw new Error('invalid_url');
      const next = { ...links, [slug]: value };
      setLinks(next);
      try {
        localStorage.setItem('ak-whatsapp-links', JSON.stringify(next));
      } catch {
        /* ignore */
      }
      appendLocalAudit('whatsapp_link', slug, actor);
      const guild = (guilds.data ?? []).find((g) => g.slug === slug);
      if (guild) {
        await supabase
          .from('guilds')
          .update({ whatsapp_url: value || null })
          .eq('id', guild.id)
          .then(
            () => undefined,
            () => undefined,
          );
      }
    });

  const saveGroupLink = (key: 'announcements' | 'newspaper') =>
    run(async () => {
      const value = (groupLinks[key] ?? '').trim();
      if (!validWhatsappLink(value)) throw new Error('invalid_url');
      const next = { ...groupLinks, [key]: value };
      setGroupLinks(next);
      try {
        localStorage.setItem('ak-group-links', JSON.stringify(next));
      } catch {
        /* ignore */
      }
      appendLocalAudit('whatsapp_link', key, actor);
    });

  const moveMember = () =>
    run(async () => {
      const guild = guildOptions(guilds.data).find((g) => g.slug === memberGuild);
      const localMove = () => {
        const member = findLocalMember(memberName);
        if (!member) throw new Error('local_user_not_found');
        // An empty choice takes the member out of every branch.
        updateLocalAccount(member.id, { guildSlug: memberGuild || null });
        appendLocalAudit('move_member', member.username, actor);
      };
      if (!memberGuild || !guild || guild.id.startsWith('official-')) {
        localMove();
        return;
      }
      try {
        const id = await findUserId(memberName);
        if (!id) throw new Error('user_not_found');
        await unwrap<null>(
          supabase.rpc('admin_update_member', {
            p_user: id,
            p_nickname: '',
            p_guild: guild.id,
          }),
        );
      } catch (x) {
        if (isBackendDown(x) || (x instanceof Error && x.message === 'user_not_found')) localMove();
        else throw x;
      }
    });

  const archiveGuild = (g: Guild) => {
    const archived = g.is_archived || isGuildArchived(g.slug);
    return run(
      async () => {
        setGuildArchived(g.slug, !archived, actor);
        if (!g.id.startsWith('official-')) {
          try {
            await unwrap<null>(
              supabase.from('guilds').update({ is_archived: !archived }).eq('id', g.id),
            );
            guilds.reload();
          } catch (x) {
            if (!isBackendDown(x)) throw x;
          }
        }
      },
      `${archived ? t('admin.unarchive') : t('news.archive')} — ${guildDisplayName(g.name)}`,
    );
  };

  const [posGuild, setPosGuild] = useState('zero');
  const [posKey, setPosKey] = useState('founder');
  const [posName, setPosName] = useState('');
  const [posLocal, setPosLocal] = useState<PositionHolders>(localHolders);
  const [posDb, setPosDb] = useState<PositionHolders | null>(null);
  useEffect(() => {
    void fetchDbHolders().then(setPosDb);
  }, []);
  const pos = positionByKey(posKey);
  const posHolders = pos
    ? posGuild === 'all'
      ? [...new Set(OFFICIAL_GUILDS.flatMap((g) => holdersFor(g.slug, pos, posLocal, posDb)))]
      : holdersFor(posGuild, pos, posLocal, posDb)
    : [];
  const changeHolder = async (name: string, remove: boolean) => {
    if (!pos) return;
    const slugs = posGuild === 'all' ? OFFICIAL_GUILDS.map((g) => g.slug) : [posGuild];
    for (const slug of slugs) setPosLocal(await setHolder(slug, pos, name, remove));
    setPosDb(await fetchDbHolders());
  };
  const addHolder = () =>
    run(async () => {
      if (!pos || !posName.trim()) return;
      await changeHolder(posName.trim().slice(0, 60), false);
      setPosName('');
    });
  const removeHolder = (name: string) =>
    run(async () => {
      await changeHolder(name, true);
    });

  if (!can('members.view') && !isPresident) return null;
  const mergedSanctions = [...localSanctions(), ...(sanctions.data ?? [])]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 30);
  return (
    <>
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

      {canShopRequests && (
        <section className="card space-y-3">
          <h2 className="font-semibold">🛍️ {t('admin.shopRequests')}</h2>
          {shopRequests.length === 0 && <p className="muted">{t('admin.shopNoRequests')}</p>}
          {shopRequests.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-2">
              <span className="flex-1">
                {r.profiles?.username ?? '—'} — {{ title_change: lang === 'ar' ? 'تغيير اللقب' : 'Title change', guild_visit: lang === 'ar' ? 'زيارة القسم' : 'Branch visit', high_rank_meeting: lang === 'ar' ? 'مقابلة رتبة عليا' : 'High-rank meeting' }[r.item_key] ?? r.item_key}
                {r.detail ? ` — ${r.detail}` : ''} ({r.price} 🪙)
              </span>
              <button className="btn btn-gold" onClick={() => void handleShopRequest(r.id, 'done')}>
                {t('admin.shopDone')}
              </button>
              <button className="btn btn-ghost" onClick={() => void handleShopRequest(r.id, 'rejected')}>
                {t('admin.shopReject')}
              </button>
            </div>
          ))}
        </section>
      )}

      {isPresident && (
        <section className="card card-3d space-y-3">
          <h2 className="font-semibold">👑 {t('admin.positions')}</h2>
          <p className="muted text-sm">{t('admin.positionsNote')}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <select
              className="input"
              aria-label={t('admin.guild')}
              value={posGuild}
              onChange={(e) => setPosGuild(e.target.value)}
            >
              <option value="all">{t('admin.allGuilds')}</option>
              {OFFICIAL_GUILDS.map((g) => (
                <option key={g.slug} value={g.slug}>
                  {GUILD_FLAGS} {guildDisplayName(g.name)}
                </option>
              ))}
            </select>
            <select
              className="input"
              aria-label={t('admin.position')}
              value={posKey}
              onChange={(e) => setPosKey(e.target.value)}
            >
              {POSITION_GROUPS.map((group) => (
                <optgroup key={group.key} label={lang === 'ar' ? group.name_ar : group.name_en}>
                  {group.positions.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.icon} {lang === 'ar' ? p.name_ar : p.name_en}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <input
              className="input"
              placeholder={t('admin.holderName')}
              aria-label={t('admin.holderName')}
              list="ak-local-members"
              maxLength={60}
              value={posName}
              onChange={(e) => setPosName(e.target.value)}
            />
          </div>
          <div className="flex gap-2 flex-wrap items-center">
            <button
              className="btn btn-gold"
              disabled={busy || !posName.trim()}
              onClick={() => void addHolder()}
            >
              {t('admin.addHolder')}
            </button>
            {posHolders.length === 0 && (
              <span className="badge badge-open">{t('guilds.positionOpen')}</span>
            )}
            {posHolders.map((name) => (
              <span key={name} className="badge holder-badge">
                「 {name} 」
                <button
                  type="button"
                  className="ms-1"
                  disabled={busy}
                  aria-label={`${t('admin.removeHolder')} ${name}`}
                  onClick={() => void removeHolder(name)}
                >
                  {t('admin.removeHolder')} ✕
                </button>
              </span>
            ))}
          </div>
        </section>
      )}

      {(can('members.warn') || isPresident) && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t('admin.sanctionsLog')}</h2>
          {mergedSanctions.length === 0 && <p className="muted">{t('common.empty')}</p>}
          <ul className="space-y-1 text-sm">
            {mergedSanctions.map((s, i) => (
              <li key={i}>
                <span className="muted">{s.at ? fmtDate(s.at, lang) : ''}</span> — {s.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {isPresident && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t('admin.whatsappLinks')}</h2>
          <p className="muted text-sm">{t('admin.whatsappNote')}</p>
          {(['announcements', 'newspaper'] as const).map((key) => (
            <div key={key} className="flex gap-2 flex-wrap items-center">
              <span className="brand w-full sm:w-40">{t(`guilds.${key}`)}</span>
              <input
                className="input flex-1 min-w-0"
                dir="ltr"
                placeholder="https://chat.whatsapp.com/..."
                aria-label={t(`guilds.${key}`)}
                value={groupLinks[key] ?? ''}
                onChange={(e) => setGroupLinks((l) => ({ ...l, [key]: e.target.value }))}
              />
              <button
                className="btn btn-gold"
                disabled={busy}
                onClick={() => void saveGroupLink(key)}
              >
                {t('common.save')}
              </button>
            </div>
          ))}
          {guildOptions(guilds.data).map((g) => (
            <div key={g.slug} className="flex gap-2 flex-wrap items-center">
              <span className="brand w-full sm:w-40" dir="ltr">
                {guildDisplayName(g.name)}
              </span>
              <input
                className="input flex-1 min-w-0"
                dir="ltr"
                placeholder="https://chat.whatsapp.com/..."
                aria-label={g.name}
                value={links[g.slug] ?? ''}
                onChange={(e) => setLinks((l) => ({ ...l, [g.slug]: e.target.value }))}
              />
              <button
                className="btn btn-gold"
                disabled={busy}
                onClick={() => void saveLink(g.slug)}
              >
                {t('common.save')}
              </button>
            </div>
          ))}
        </section>
      )}

      {isPresident && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t('admin.contacts')}</h2>
          {shownContacts.length === 0 && <p className="muted">{t('common.empty')}</p>}
          {shownContacts.map((c) => (
            <div key={c.id} className="grid gap-2 sm:grid-cols-5 items-end">
              <input
                className="input"
                aria-label={t('admin.contactLabel')}
                maxLength={60}
                value={draft[c.id]?.label_ar ?? c.label_ar}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, [c.id]: { ...d[c.id], label_ar: e.target.value } }))
                }
              />
              <input
                className="input"
                aria-label={t('admin.contactLabel')}
                maxLength={60}
                dir="ltr"
                value={draft[c.id]?.label_en ?? c.label_en}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, [c.id]: { ...d[c.id], label_en: e.target.value } }))
                }
              />
              <input
                className="input"
                aria-label={t('admin.contactValue')}
                maxLength={120}
                dir="ltr"
                value={draft[c.id]?.value ?? c.value}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, [c.id]: { ...d[c.id], value: e.target.value } }))
                }
              />
              <input
                className="input"
                aria-label="URL"
                placeholder="https://…"
                dir="ltr"
                value={draft[c.id]?.url ?? c.url ?? ''}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, [c.id]: { ...d[c.id], url: e.target.value } }))
                }
              />
              <button className="btn btn-gold" disabled={busy} onClick={() => void saveContact(c)}>
                {t('common.save')}
              </button>
            </div>
          ))}
          <div className="grid gap-2 sm:grid-cols-5 items-end">
            <input
              className="input"
              aria-label={t('admin.contactLabel')}
              maxLength={60}
              placeholder={t('admin.contactLabel')}
              value={newContact.label_ar}
              onChange={(e) => setNewContact((c) => ({ ...c, label_ar: e.target.value }))}
            />
            <input
              className="input"
              aria-label={t('admin.contactLabel')}
              maxLength={60}
              dir="ltr"
              placeholder={t('admin.contactLabel')}
              value={newContact.label_en}
              onChange={(e) => setNewContact((c) => ({ ...c, label_en: e.target.value }))}
            />
            <input
              className="input"
              aria-label={t('admin.contactValue')}
              maxLength={120}
              dir="ltr"
              placeholder={t('admin.contactValue')}
              value={newContact.value}
              onChange={(e) => setNewContact((c) => ({ ...c, value: e.target.value }))}
            />
            <input
              className="input"
              aria-label="URL"
              placeholder="https://…"
              dir="ltr"
              value={newContact.url}
              onChange={(e) => setNewContact((c) => ({ ...c, url: e.target.value }))}
            />
            <button
              className="btn btn-gold"
              disabled={
                busy ||
                (!newContact.label_ar.trim() &&
                  !newContact.label_en.trim() &&
                  !newContact.value.trim())
              }
              onClick={() => void addContact()}
            >
              {t('common.save')}
            </button>
          </div>
        </section>
      )}

      {(can('guilds.manage_members') || isPresident) && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t('admin.memberGuild')}</h2>
          <div className="flex gap-2 flex-wrap">
            <input
              className="input flex-1 min-w-0"
              placeholder={t('admin.username')}
              aria-label={t('admin.username')}
              list="ak-local-members"
              maxLength={60}
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
            />
            <select
              className="input flex-1 min-w-0"
              aria-label={t('admin.guild')}
              value={memberGuild}
              onChange={(e) => setMemberGuild(e.target.value)}
            >
              <option value="">{t('admin.guild')}</option>
              {guildOptions(guilds.data)
                .filter((g) => !g.is_archived && !isGuildArchived(g.slug))
                .map((g) => (
                  <option key={g.slug} value={g.slug}>
                    {GUILD_FLAGS} {guildDisplayName(g.name)}
                  </option>
                ))}
            </select>
            <button
              className="btn btn-gold"
              disabled={busy || !memberName.trim()}
              onClick={() => void moveMember()}
            >
              {t('admin.move')}
            </button>
          </div>
        </section>
      )}

      {isPresident && (
        <section className="card space-y-3">
          <h3 className="font-semibold">{t('admin.guildArchive')}</h3>
          <ul className="space-y-1 text-sm">
            {guildOptions(guilds.data).map((g) => {
              const archived = g.is_archived || isGuildArchived(g.slug);
              return (
                <li key={g.id} className="flex justify-between gap-2 items-center flex-wrap">
                  <span dir="ltr">
                    {GUILD_FLAGS} {guildDisplayName(g.name)}
                    {archived ? ' (archived)' : ''}
                  </span>
                  <button
                    className="btn btn-ghost"
                    disabled={busy}
                    onClick={() => void archiveGuild(g)}
                  >
                    {archived ? t('admin.unarchive') : t('news.archive')}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
