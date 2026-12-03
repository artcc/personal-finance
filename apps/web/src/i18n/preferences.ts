export type Locale = 'en-GB' | 'es-ES';
export type LocalePreference = Locale | 'auto';
type Preference = 'language' | 'numbers';

export function detectLanguage(languages: readonly string[]): Locale {
  for (const language of languages) {
    const base = language.toLowerCase().split('-')[0];
    if (base === 'es') return 'es-ES';
    if (base === 'en') return 'en-GB';
  }
  return 'en-GB';
}

export function cookiePreference(cookies: string, name: Preference): LocalePreference {
  const prefix = `pf_${name}=`;
  const value = cookies
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
  return value === 'es-ES' || value === 'en-GB' ? value : 'auto';
}

// Keep the parsing rules stable in this tab while an amount is being edited.
const cookies = typeof document === 'undefined' ? '' : document.cookie;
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
  document.cookie = `pf_${name}=${value}; Path=/; Max-Age=${value === 'auto' ? 0 : 31536000}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
}
