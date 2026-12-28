import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, unwrap } from '../lib/supabase';
import { useQuery } from '../hooks/useQuery';
import { useAuth } from '../features/auth/AuthContext';
import { errorText } from '../lib/errors';

interface Daily {
  date: string;
  question: string;
  choices: string[];
  my_choice: number | null;
  streak: number;
  yesterday: { question: string; correct_index: number; my_choice: number | null };
}

const LOCAL_QUESTIONS = [
  { q: 'مين بطل أنمي ون بيس؟', c: ['لوفي', 'زورو', 'سانجي', 'نامي'], a: 0 },
  { q: 'كام عدد ألوان قوس قزح؟', c: ['5', '6', '7', '8'], a: 2 },
  { q: 'مين صاحب الشارينغان في ناروتو؟', c: ['ناروتو', 'ساسكي', 'ساكورا', 'روك لي'], a: 1 },
  { q: 'أكبر كوكب في المجموعة الشمسية؟', c: ['زحل', 'المريخ', 'الأرض', 'المشتري'], a: 3 },
  { q: 'مين بطل دراغون بول؟', c: ['فيجيتا', 'بيكولو', 'غوكو', 'غوهان'], a: 2 },
  { q: 'كام ضلع في الشكل السداسي؟', c: ['5', '6', '7', '8'], a: 1 },
  { q: 'عاصمة اليابان إيه؟', c: ['أوساكا', 'كيوتو', 'طوكيو', 'ناغويا'], a: 2 },
];

const dayKey = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d);

export default function DailyQuestion() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === 'ar';
  const { profile, isAdmin, isLocal } = useAuth();
  const uid = profile?.id ?? '';
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({ q: '', c: ['', '', '', ''], a: 0 });

  const q = useQuery(`daily-question:${uid}`, async (): Promise<Daily> => {
    if (!isLocal) {
      // Server members never fall back to the on-device questions: an
      // answer saved only here would look registered but earn nothing.
      return unwrap<Daily>(supabase.rpc('get_daily_question'));
    }
    const today = dayKey();
    const idx = Math.floor(Date.parse(today) / 86400000) % LOCAL_QUESTIONS.length;
    const yIdx = (idx - 1 + LOCAL_QUESTIONS.length) % LOCAL_QUESTIONS.length;
    const saved = JSON.parse(localStorage.getItem(`ak-daily-answers:${uid}`) ?? '{}') as Record<
      string,
      number
    >;
    return {
      date: today,
      question: LOCAL_QUESTIONS[idx].q,
      choices: LOCAL_QUESTIONS[idx].c,
      my_choice: saved[today] ?? null,
      streak: 0,
      yesterday: {
        question: LOCAL_QUESTIONS[yIdx].q,
        correct_index: LOCAL_QUESTIONS[yIdx].a,
        my_choice: saved[dayKey(new Date(Date.now() - 86400000))] ?? null,
      },
    };
  });

  async function answer(choice: number) {
    if (busy) return;
    setBusy(true);
    setMsg('');
    if (isLocal) {
      const key = `ak-daily-answers:${uid}`;
      const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, number>;
      saved[dayKey()] = choice;
      localStorage.setItem(key, JSON.stringify(saved));
      q.reload();
      setBusy(false);
      return;
    }
    const { error } = await supabase.rpc('answer_daily_question', { p_choice: choice });
    if (error) setMsg(errorText(error.message, t));
    q.reload();
    setBusy(false);
  }

  const [adding, setAdding] = useState(false);
  async function addQuestion() {
    if (adding) return;
    setAdding(true);
    const { error } = await supabase.rpc('add_daily_question', {
      p_question: draft.q,
      p_choices: draft.c,
      p_correct: draft.a,
    });
    setMsg(error ? errorText(error.message, t) : ar ? 'اتضاف السؤال ✅' : 'Question added ✅');
    if (!error) setDraft({ q: '', c: ['', '', '', ''], a: 0 });
    setAdding(false);
  }

  const d = q.data;
  if (!d) {
    if (q.error)
      return (
        <section className="card space-y-3">
          <p className="muted">{errorText(q.error, t)}</p>
          <button className="btn btn-ghost" onClick={() => q.reload()}>
            {ar ? 'حاول تاني' : 'Try again'}
          </button>
        </section>
      );
    return null;
  }
  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-lg">❓ {ar ? 'سؤال المملكة اليومي' : 'Daily kingdom question'}</h2>
        <span className="badge">🔥 {ar ? `سلسلة الصح: ${d.streak}` : `Streak: ${d.streak}`}</span>
      </div>
      <p className="text-lg">{d.question}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {d.choices.map((choice, i) => (
          <button
            key={i}
            className={`btn ${d.my_choice === i ? 'btn-gold' : 'btn-ghost'}`}
            disabled={d.my_choice !== null || busy}
            onClick={() => void answer(i)}
          >
            {choice}
          </button>
        ))}
      </div>
      {d.my_choice !== null && (
        <p className="muted">
          {ar
            ? 'اتسجلت إجابتك ✅ النتيجة والنقاط بكرة.'
            : 'Answer saved ✅ Result and points tomorrow.'}
        </p>
      )}
      {d.yesterday.my_choice !== null && (
        <p className="muted text-sm">
          {ar ? 'سؤال امبارح: ' : 'Yesterday: '}
          {d.yesterday.my_choice === d.yesterday.correct_index
            ? ar
              ? isLocal
                ? 'إجابتك كانت صح 🎉'
                : 'إجابتك كانت صح وخدت 50 نقطة 🎉'
              : isLocal
                ? 'You were right 🎉'
                : 'You were right and got 50 points 🎉'
            : ar
              ? 'إجابتك كانت غلط.'
              : 'Your answer was wrong.'}
        </p>
      )}
      {msg && <p className="muted">{msg}</p>}
      {isAdmin && !isLocal && (
        <details>
          <summary className="muted cursor-pointer">{ar ? 'زود سؤال (أدمن)' : 'Add a question (admin)'}</summary>
          <div className="space-y-2 mt-2">
            <input
              className="input"
              placeholder={ar ? 'السؤال' : 'Question'}
              value={draft.q}
              onChange={(e) => setDraft({ ...draft, q: e.target.value })}
            />
            {draft.c.map((choice, i) => (
              <div key={i} className="flex gap-2 items-center">
                <input
                  className="input"
                  placeholder={`${ar ? 'اختيار' : 'Choice'} ${i + 1}`}
                  value={choice}
                  onChange={(e) => {
                    const c = [...draft.c];
                    c[i] = e.target.value;
                    setDraft({ ...draft, c });
                  }}
                />
                <label className="muted text-sm shrink-0">
                  <input
                    type="radio"
                    name="daily-correct"
                    checked={draft.a === i}
                    onChange={() => setDraft({ ...draft, a: i })}
                  />{' '}
                  {ar ? 'الصح' : 'Correct'}
                </label>
              </div>
            ))}
            <button className="btn btn-gold" disabled={adding} onClick={() => void addQuestion()}>
              {ar ? 'ضيف السؤال' : 'Add question'}
            </button>
          </div>
        </details>
      )}
    </section>
  );
}
