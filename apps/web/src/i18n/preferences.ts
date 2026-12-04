export type Locale = 'en-GB' | 'es-ES';
export type LocalePreference = Locale | 'auto';
type Preference = 'language' | 'numbers';
export type ThemePreference = 'auto' | 'light' | 'dark';

export function detectLanguage(languages: readonly string[]): Locale {
  for (const language of languages) {
    const base = language.toLowerCase().split('-')[0];
    if (base === 'es') return 'es-ES';
    if (base === 'en') return 'en-GB';
  }
  return 'en-GB';
}

function cookieValue(cookies: string, name: Preference | 'theme') {
  const prefix = `pf_${name}=`;
  return cookies
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

export function cookiePreference(cookies: string, name: Preference): LocalePreference {
  const value = cookieValue(cookies, name);
  return value === 'es-ES' || value === 'en-GB' ? value : 'auto';
}

const cookies = typeof document === 'undefined' ? '' : document.cookie;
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

function writeCookie(name: Preference | 'theme', value: LocalePreference | ThemePreference) {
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
