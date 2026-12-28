import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { highlightSegments } from '../utils/text';
import SupportButton from '../components/SupportButton';
import {
  LOCAL_FAQ,
  LOCAL_FAQ_CATEGORIES,
  hasHelpFeedback,
  recordHelpFeedback,
  searchLocalFaq,
  type FaqArticle,
} from '../lib/localContent';
import type { HelpArticle, HelpCategory } from '../types/models';

const PAGE = 10;

function Highlight({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightSegments(text, query).map(([s, m], i) =>
        m ? <mark key={i}>{s}</mark> : <span key={i}>{s}</span>,
      )}
    </>
  );
}

function Feedback({ id }: { id: string }) {
  const { t } = useTranslation();
  const { session } = useAuth();
  const [sent, setSent] = useState(() => hasHelpFeedback(id));
  async function send(helpful: boolean) {
    // Kept on this device first, so the thanks shows even with no database;
    // a database article also reports it there when someone is signed in.
    recordHelpFeedback(id, helpful);
    setSent(true);
    if (session && !id.startsWith('local-faq-')) {
      await supabase
        .from('help_feedback')
        .insert({ article_id: id, helpful, user_id: session.user.id })
        .then(
          () => undefined,
          () => undefined,
        );
    }
  }
  return sent ? (
    <p className="ok text-sm">{t('help.thanks')}</p>
  ) : (
    <p className="text-sm mt-2">
      {t('help.wasHelpful')}{' '}
      <button className="btn btn-ghost" onClick={() => void send(true)}>
        {t('help.helpful')}
      </button>{' '}
      <button className="btn btn-ghost" onClick={() => void send(false)}>
        {t('help.notHelpful')}
      </button>
    </p>
  );
}

export default function HelpCenter() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [cat, setCat] = useState('');
  const cats = useQuery('help-cats', () =>
    unwrap<HelpCategory[]>(
      supabase.from('help_categories').select('*').eq('is_published', true).order('sort_order'),
    ).catch(() => [] as HelpCategory[]),
  );
  const arts = useQuery('help-arts', () =>
    unwrap<HelpArticle[]>(
      supabase.from('help_articles').select('*').eq('is_published', true).limit(100),
    ).catch(() => [] as HelpArticle[]),
  );

  // Database answers win when they exist; until then the bundled answers
  // below are the help center, search and categories included.
  const fromDb = (arts.data ?? []).length > 0;
  const articles: FaqArticle[] = fromDb ? (arts.data as FaqArticle[]) : LOCAL_FAQ;
  // Articles and categories must come from the same source, or the
  // category ids never match and every category looks empty. Empty
  // categories are hidden either way.
  const allCategories = fromDb ? (cats.data ?? []) : LOCAL_FAQ_CATEGORIES;
  const categories = allCategories.filter((c) => articles.some((a) => a.category_id === c.id));
  const shown = cat ? articles.filter((a) => a.category_id === cat) : articles;
  const hits = query.trim() ? searchLocalFaq(query, lang, articles) : null;
  const results = hits?.slice(page * PAGE, page * PAGE + PAGE);
  const hasNext = (hits?.length ?? 0) > (page + 1) * PAGE;

  useEffect(() => {
    // Log searches (query text + result count only; no user identity) so
    // admins can find unanswered topics. Only worth it with a database.
    if (!fromDb || !hits || page !== 0) return;
    const count = hits.length;
    void supabase
      .from('help_search_logs')
      .insert({ query: query.slice(0, 200), language: lang, results_count: count })
      .then(
        () => undefined,
        () => undefined,
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, lang, page, fromDb]);

  function submit(e: FormEvent) {
    e.preventDefault();
    setPage(0);
    setQuery(input);
  }

  function clearSearch() {
    setInput('');
    setQuery('');
    setPage(0);
  }

  function showAll() {
    clearSearch();
    setCat('');
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('help.title')}</h1>
      <form onSubmit={submit} className="flex gap-2">
        <input
          className="input flex-1 min-w-0"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('help.searchPlaceholder')}
          aria-label={t('common.search')}
        />
        <button className="btn btn-gold shrink-0">{t('common.search')}</button>
        {(input || query) && (
          <button type="button" className="btn btn-ghost shrink-0" onClick={clearSearch}>
            {t('common.clear')}
          </button>
        )}
        {(input || query || cat) && (
          <button type="button" className="btn btn-ghost shrink-0" onClick={showAll}>
            {t('help.showAll')}
          </button>
        )}
      </form>

      {query && (
        <section className="space-y-3" aria-live="polite">
          {results?.length === 0 && (
            <div className="card space-y-3">
              <p>{t('help.noAnswer')}</p>
              <SupportButton />
            </div>
          )}
          {results?.map((r) => (
            <details key={r.id} className="card" open>
              <summary className="font-semibold cursor-pointer">
                <Highlight text={lang === 'ar' ? r.question_ar : r.question_en} query={query} />
              </summary>
              <p className="mt-2 whitespace-pre-wrap">
                <Highlight text={lang === 'ar' ? r.answer_ar : r.answer_en} query={query} />
              </p>
              <Feedback id={r.id} />
            </details>
          ))}
          {results && results.length > 0 && (
            <div className="flex gap-2">
              <button
                className="btn btn-ghost"
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
              >
                {t('common.previous')}
              </button>
              <button
                className="btn btn-ghost"
                disabled={!hasNext}
                onClick={() => setPage((p) => p + 1)}
              >
                {t('common.next')}
              </button>
            </div>
          )}
        </section>
      )}

      {!query && (
        <>
          <section>
            <h2 className="font-semibold mb-2">{t('help.categories')}</h2>
            <div className="flex gap-2 flex-wrap">
              <button className={`btn ${cat === '' ? '' : 'btn-ghost'}`} onClick={() => setCat('')}>
                {t('help.popular')}
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  className={`btn ${cat === c.id ? '' : 'btn-ghost'}`}
                  onClick={() => setCat(c.id)}
                >
                  {lang === 'ar' ? c.name_ar : c.name_en}
                </button>
              ))}
            </div>
          </section>
          <section className="space-y-3">
            {shown.length === 0 && <p className="muted">{t('common.empty')}</p>}
            {shown.map((a) => (
              <details key={a.id} className="card">
                <summary className="font-semibold cursor-pointer">
                  {lang === 'ar' ? a.question_ar : a.question_en}
                </summary>
                <p className="mt-2 whitespace-pre-wrap">
                  {lang === 'ar' ? a.answer_ar : a.answer_en}
                </p>
                <Feedback id={a.id} />
              </details>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
