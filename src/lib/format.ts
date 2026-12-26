// Latin digits are used in Arabic too, so numbers read the same in every Arabic-speaking country.
const loc = (lang: string) => (lang === 'ar' ? 'ar-u-nu-latn' : 'en');
export const fmtNumber = (n: number, lang: string) => new Intl.NumberFormat(loc(lang)).format(n);
export const fmtDate = (iso: string, lang: string) =>
  new Intl.DateTimeFormat(loc(lang), { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
export const fmtDay = (iso: string, lang: string) =>
  new Intl.DateTimeFormat(loc(lang), { dateStyle: 'medium' }).format(new Date(iso));
export const pickName = (
  o: { name_ar: string; name_en: string } | null | undefined,
  lang: string,
) => (o ? (lang === 'ar' ? o.name_ar : o.name_en) : '');
