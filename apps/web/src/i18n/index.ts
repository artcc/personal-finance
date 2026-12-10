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

function isMessageObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeMessages(
  base: Record<string, unknown>,
  overrides: Record<string, unknown>,
): Record<string, unknown> {
  const merged = { ...base };
  for (const [key, override] of Object.entries(overrides)) {
    const original = merged[key];
    merged[key] =
      isMessageObject(original) && isMessageObject(override)
        ? mergeMessages(original, override)
        : override;
  }
  return merged;
}

// en-US is a regional overlay. Materialize its en-GB baseline so it has a complete bundle.
const englishGb = resources['en-GB'] ?? {};
const englishUs = resources['en-US'] ?? {};
resources['en-US'] = Object.fromEntries(
  [...new Set([...Object.keys(englishGb), ...Object.keys(englishUs)])].map((namespace) => [
    namespace,
    mergeMessages(englishGb[namespace] ?? {}, englishUs[namespace] ?? {}),
  ]),
);

await i18n.use(initReactI18next).init({
  lng: activeLanguage(),
  fallbackLng: false,
  supportedLngs: Object.keys(resources),
  defaultNS: 'common',
  ns: Object.keys(resources['en-GB'] ?? {}),
  resources,
  interpolation: { escapeValue: false },
  returnNull: false,
});
export default i18n;
