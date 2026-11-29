// Screen language (owner, 2026-11-22: "do it how others usually do"): the translations live inside the app, one file
// per language (es.ts, pt.ts, ru.ts, uk.ts); the chosen language is saved in the database (Settings → app_language)
// so it follows the user to a new iPhone. Every visible text goes through t(); the keys are the English text.
// A missing translation shows the English text (never an empty screen). i18n.test.ts checks every file is complete.
// No "@/" imports: pure, so lib files and Node tests can use it.
import es from './es.ts';
import pt from './pt.ts';
import ru from './ru.ts';
import uk from './uk.ts';

export type Lang = 'en' | 'es' | 'pt' | 'ru' | 'uk';

export const LANGUAGES: Record<Lang, string> = {
  en: 'English',
  es: 'Español',
  pt: 'Português',
  ru: 'Русский',
  uk: 'Українська',
};

const LOCALES: Record<Lang, string> = { en: 'en-US', es: 'es-US', pt: 'pt-BR', ru: 'ru-RU', uk: 'uk-UA' };

export const dictionaries: Record<Exclude<Lang, 'en'>, Record<string, string>> = { es, pt, ru, uk };

let current: Lang = 'en';
const listeners = new Set<(lang: Lang) => void>();

export const isLang = (x: unknown): x is Lang => typeof x === 'string' && x in LANGUAGES;

/** The iPhone's language when we have it ("ru-RU" → ru), else English. */
export function langFromLocale(tag: string | undefined | null): Lang {
  const code = (tag ?? '').toLowerCase().split(/[-_]/)[0];
  return isLang(code) ? code : 'en';
}

export function setLanguage(lang: Lang) {
  if (lang === current) return;
  current = lang;
  listeners.forEach((f) => f(lang));
}

export const language = () => current;

/** Called when the language changes (the app's root redraws every screen). Returns the "stop listening" function. */
export function onLanguageChange(f: (lang: Lang) => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}

export const locale = () => LOCALES[current];

export function t(text: string, vars?: Record<string, string | number>): string {
  let out = current === 'en' ? text : dictionaries[current][text] || text;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return out;
}
