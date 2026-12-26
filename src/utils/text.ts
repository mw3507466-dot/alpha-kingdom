// Arabic-aware normalization used for client-side highlighting (mirrors public.normalize_text in SQL).
export function normalizeText(t: string): string {
  return t
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase();
}

// Split text into [text, isMatch] segments for the given search terms (normalization-aware).
export function highlightSegments(text: string, query: string): Array<[string, boolean]> {
  const terms = normalizeText(query)
    .split(/\s+/)
    .filter((x) => x.length >= 2);
  if (!terms.length) return [[text, false]];
  const norm = normalizeText(text);
  // normalization is 1:1 per character except removed diacritics; fall back to plain text if lengths differ
  if (norm.length !== text.length) return [[text, false]];
  const marks = new Array<boolean>(text.length).fill(false);
  for (const term of terms) {
    let i = norm.indexOf(term);
    while (i !== -1) {
      for (let k = i; k < i + term.length; k++) marks[k] = true;
      i = norm.indexOf(term, i + term.length);
    }
  }
  const out: Array<[string, boolean]> = [];
  let start = 0;
  for (let i = 1; i <= text.length; i++) {
    if (i === text.length || marks[i] !== marks[start]) {
      out.push([text.slice(start, i), marks[start]]);
      start = i;
    }
  }
  return out;
}

export function sanitizeSearch(q: string): string {
  return q
    .replace(/[%,()\\*_"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}
