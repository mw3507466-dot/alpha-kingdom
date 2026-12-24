import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { highlightSegments } from '../utils/text';
import { ContactList } from './Support';
import type { HelpArticle, HelpCategory, SearchHit } from '../types/models';

const PAGE = 10;

function Highlight({ text, query }: { text: string; query: string }) {
  return <>{highlightSegments(text, query).map(([s, m], i) => (m ? <mark key={i}>{s}</mark> : <span key={i}>{s}</span>))}</>;
}

function Feedback({ id }: { id: string }) {
  const { t } = useTranslation();
  const { session } = useAuth();
  const [sent, setSent] = useState(false);
  if (!session) return null;
  async function send(helpful: boolean) {
    const { error } = await supabase.from('help_feedback').insert({ article_id: id, helpful, user_id: session?.user.id });
    if (!error) setSent(true);
  }
  return sent ? <p className="ok text-sm">{t('help.thanks')}</p> : (
    <p className="text-sm mt-2">{t('help.wasHelpful')}{' '}
      <button className="btn btn-ghost" onClick={() => void send(true)}>{t('help.helpful')}</button>{' '}
      <button className="btn btn-ghost" onClick={() => void send(false)}>{t('help.notHelpful')}</button></p>
  );
}

export default function HelpCenter() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [cat, setCat] = useState('');
  const cats = useQuery('help-cats', () => unwrap<HelpCategory[]>(supabase.from('help_categories').select('*').eq('is_published', true).order('sort_order')));
  const arts = useQuery(`help-arts:${cat}`, async () => {
    let q = supabase.from('help_articles').select('*').eq('is_published', true).limit(50);
    if (cat) q = q.eq('category_id', cat); else q = q.eq('is_popular', true);
    return unwrap<HelpArticle[]>(q);
  });
  const hits = useQuery(`help-search:${query}:${lang}:${page}`, async () => {
    if (!query.trim()) return null;
    return unwrap<SearchHit[]>(supabase.rpc('search_help', { p_query: query, p_lang: lang, p_limit: PAGE + 1, p_offset: page * PAGE }));
  });

  useEffect(() => {
    // Log searches (query text + result count only; no user identity) so admins can find unanswered topics.
    if (!hits.data || page !== 0) return;
    const count = hits.data.length;
    void (async () => {
      await supabase.from('help_search_logs').insert({ query: query.slice(0, 200), language: lang, results_count: count });
    })();
  }, [hits.data, query, lang, page]);

  function submit(e: FormEvent) { e.preventDefault(); setPage(0); setQuery(input); }
  const results = hits.data?.slice(0, PAGE);
  const hasNext = (hits.data?.length ?? 0) > PAGE;
  const popular = arts.data ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('help.title')}</h1>
      <form onSubmit={submit} className="flex gap-2">
        <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('help.searchPlaceholder')} aria-label={t('common.search')} />
        <button className="btn btn-gold">{t('common.search')}</button>
      </form>

      {query && (
        <section className="space-y-3" aria-live="polite">
          {hits.loading && <p className="muted">{t('common.loading')}</p>}
          {results?.length === 0 && (
            <div className="card space-y-3"><p>{t('help.noAnswer')}</p><ContactList /></div>
          )}
          {results?.map((r) => (
            <details key={r.id} className="card" open>
              <summary className="font-semibold cursor-pointer"><Highlight text={r.question} query={query} /></summary>
              <p className="mt-2 whitespace-pre-wrap"><Highlight text={r.answer} query={query} /></p>
              <Feedback id={r.id} />
            </details>
          ))}
          {results && results.length > 0 && (
            <div className="flex gap-2">
              <button className="btn btn-ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t('common.previous')}</button>
              <button className="btn btn-ghost" disabled={!hasNext} onClick={() => setPage((p) => p + 1)}>{t('common.next')}</button>
            </div>
          )}
        </section>
      )}

      {!query && (
        <>
          <section>
            <h2 className="font-semibold mb-2">{t('help.categories')}</h2>
            <div className="flex gap-2 flex-wrap">
              <button className={`btn ${cat === '' ? '' : 'btn-ghost'}`} onClick={() => setCat('')}>{t('help.popular')}</button>
              {cats.data?.map((c) => (
                <button key={c.id} className={`btn ${cat === c.id ? '' : 'btn-ghost'}`} onClick={() => setCat(c.id)}>{lang === 'ar' ? c.name_ar : c.name_en}</button>
              ))}
            </div>
          </section>
          <section className="space-y-3">
            {popular.length === 0 && <p className="muted">{t('common.empty')}</p>}
            {popular.map((a) => (
              <details key={a.id} className="card">
                <summary className="font-semibold cursor-pointer">{lang === 'ar' ? a.question_ar : a.question_en}</summary>
                <p className="mt-2 whitespace-pre-wrap">{lang === 'ar' ? a.answer_ar : a.answer_en}</p>
                <Feedback id={a.id} />
              </details>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
