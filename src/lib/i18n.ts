import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../locales/en/common.json';
import ar from '../locales/ar/common.json';

export type Lang = 'ar' | 'en';

function savedLang(): Lang {
  try {
    const v = localStorage.getItem('ak_lang');
    if (v === 'en' || v === 'ar') return v;
  } catch {
    /* storage unavailable */
  }
  return 'ar'; // Arabic is the primary language
}

export function applyLanguage(lang: Lang) {
  void i18n.changeLanguage(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  try {
    localStorage.setItem('ak_lang', lang);
  } catch {
    /* ignore */
  }
}

export function applyTheme(theme: 'dark' | 'light') {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('ak_theme', theme);
  } catch {
    /* ignore */
  }
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng: savedLang(),
  fallbackLng: 'ar',
  interpolation: { escapeValue: false }, // React escapes output
});
document.documentElement.lang = savedLang();
document.documentElement.dir = savedLang() === 'ar' ? 'rtl' : 'ltr';
try {
  const th = localStorage.getItem('ak_theme');
  document.documentElement.dataset.theme = th === 'light' ? 'light' : 'dark';
} catch {
  document.documentElement.dataset.theme = 'dark';
}

export default i18n;
