import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { assistantAnswer } from '../lib/assistant';

interface Msg {
  from: 'me' | 'bot';
  text: string;
}

export default function Assistant() {
  const { t, i18n } = useTranslation();
  const [msgs, setMsgs] = useState<Msg[]>([{ from: 'bot', text: t('assistant.hello') }]);
  const [input, setInput] = useState('');

  function ask(question: string) {
    const q = question.trim();
    if (!q) return;
    setMsgs((m) => [
      ...m,
      { from: 'me', text: q },
      { from: 'bot', text: assistantAnswer(q, i18n.language) },
    ]);
    setInput('');
  }

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      <h1 className="text-3xl font-bold brand">{t('assistant.title')}</h1>
      <p className="muted">{t('assistant.note')}</p>
      <div className="flex flex-wrap gap-2">
        {['assistant.qBranches', 'assistant.qRanks', 'assistant.qGames', 'assistant.qRules'].map(
          (k) => (
            <button key={k} className="btn btn-ghost" onClick={() => ask(t(k))}>
              {t(k)}
            </button>
          ),
        )}
      </div>
      <div className="card space-y-3" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={m.from === 'me' ? 'text-end' : ''}>
            <p
              className={`inline-block whitespace-pre-wrap rounded-2xl px-3 py-2 ${m.from === 'me' ? 'btn-gold' : 'bg-[var(--surface-2)]'}`}
            >
              {m.text}
            </p>
          </div>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <input
          className="input flex-1 min-w-0"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('assistant.placeholder')}
          aria-label={t('assistant.placeholder')}
        />
        <button
          className="btn btn-gold shrink-0"
          disabled={!input.trim()}
          title={!input.trim() ? t('assistant.writeQuestion') : undefined}
        >
          {t('assistant.send')}
        </button>
      </form>
    </div>
  );
}
