export function sortByLabel<T extends { label: string }>(options: readonly T[], locale: string) {
  const collator = new Intl.Collator(locale);
  return [...options].sort((a, b) => collator.compare(a.label, b.label));
}
