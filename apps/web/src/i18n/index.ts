import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { activeLanguage } from './preferences';

const files = import.meta.glob<Record<string, unknown>>('./locales/*/*.json', {
  eager: true,
  import: 'default',
});
const resources: Record<string, Record<string, Record<string, unknown>>> = {};
for (const [path, messages] of Object.entries(files)) {
  const [, , locale, filename] = path.split('/');
  if (!locale || !filename) throw new Error(`Invalid translation path: ${path}`);
  (resources[locale] ??= {})[filename.replace(/\.json$/, '')] = messages;
}
await i18n.use(initReactI18next).init({
  lng: activeLanguage(),
  fallbackLng: 'en-GB',
  supportedLngs: Object.keys(resources),
  defaultNS: 'common',
  ns: Object.keys(resources['en-GB'] ?? {}),
  resources,
  interpolation: { escapeValue: false },
  returnNull: false,
});
export default i18n;
