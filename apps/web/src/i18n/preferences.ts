export const locales = [
  'de-DE',
  'en-GB',
  'en-US',
  'es-ES',
  'fr-FR',
  'it-IT',
  'nl-NL',
  'pl-PL',
  'pt-PT',
  'sv-SE',
] as const;
export type Locale = (typeof locales)[number];
export type LocalePreference = Locale | 'auto';
type Preference = 'language' | 'numbers';
export type RecordFilter = 'payment_frequency' | 'investment_kind';
type PreferenceCookie = Preference | RecordFilter | 'theme' | 'dates' | 'record_view';
export const dateOrders = ['dmy', 'mdy', 'ymd'] as const;
export type DateOrder = (typeof dateOrders)[number] | 'auto';
export type ThemePreference = 'auto' | 'light' | 'dark';

export function detectLanguage(languages: readonly string[]): Locale {
  for (const language of languages) {
    try {
      const { language: base, region } = new Intl.Locale(language);
      const exact = locales.find((locale) => locale === `${base}-${region}`);
      const match = exact ?? locales.find((locale) => locale.startsWith(`${base}-`));
      if (match) return match;
    } catch {
      // Ignore malformed browser tags and continue with the next preference.
    }
  }
  return 'en-GB';
}

function cookieValue(cookies: string, name: PreferenceCookie) {
  const prefix = `pf_${name}=`;
  return cookies
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

export function cookiePreference(cookies: string, name: Preference): LocalePreference {
  const value = cookieValue(cookies, name);
  return locales.find((locale) => locale === value) ?? 'auto';
}

const cookies = typeof document === 'undefined' ? '' : document.cookie;
const storedDateOrder = cookieValue(cookies, 'dates');
let dates: DateOrder = dateOrders.find((order) => order === storedDateOrder) ?? 'auto';
export const datePreference = () => dates;

export function saveDatePreference(value: DateOrder) {
  dates = value;
  writeCookie('dates', value);
}
const storedTheme = cookieValue(cookies, 'theme');
let theme: ThemePreference =
  storedTheme === 'light' || storedTheme === 'dark' ? storedTheme : 'auto';
export const themePreference = () => theme;
// Keep the parsing rules stable in this tab while an amount is being edited.
const preferences = {
  language: cookiePreference(cookies, 'language'),
  numbers: cookiePreference(cookies, 'numbers'),
};
export const preference = (name: Preference) => preferences[name];
const browserLanguage = detectLanguage(
  typeof navigator === 'undefined'
    ? []
    : navigator.languages?.length
      ? navigator.languages
      : [navigator.language],
);
export const activeLanguage = () =>
  preferences.language === 'auto' ? browserLanguage : preferences.language;
export const numberLocale = () =>
  preferences.numbers === 'auto' ? activeLanguage() : preferences.numbers;

export function savePreference(name: Preference, value: LocalePreference) {
  preferences[name] = value;
  writeCookie(name, value);
}

export type RecordView = 'list' | 'cards';
export function recordViewPreference(): RecordView {
  return cookieValue(document.cookie, 'record_view') === 'cards' ? 'cards' : 'list';
}
export function saveRecordView(value: RecordView) {
  writeCookie('record_view', value);
}

export function recordFilterPreference<T extends string>(
  name: RecordFilter,
  choices: readonly T[],
  fallback: T,
) {
  const stored = cookieValue(document.cookie, name);
  return choices.find((choice) => choice === stored) ?? fallback;
}

export function saveRecordFilter(name: RecordFilter, value: string) {
  writeCookie(name, value);
}

function writeCookie(name: PreferenceCookie, value: string) {
  document.cookie = `pf_${name}=${value}; Path=/; Max-Age=${value === 'auto' ? 0 : 31536000}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
}

export function applyTheme() {
  const dark =
    theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColor)
    themeColor.content = getComputedStyle(root).getPropertyValue('--background').trim();
}

export function saveTheme(value: ThemePreference) {
  theme = value;
  writeCookie('theme', value);
  applyTheme();
}
