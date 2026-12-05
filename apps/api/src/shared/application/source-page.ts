import type { SourceListInput } from './financial-input.js';

interface NamedSource {
  id: string;
  revision: { input: { name: string; startsOn: string } };
}

export function sourcePage<T extends NamedSource>(
  records: T[],
  { order, page, pageSize }: Pick<SourceListInput, 'order' | 'page' | 'pageSize'>,
  amount: (row: T) => string,
) {
  if (order) {
    const direction = order.endsWith('Desc') ? -1 : 1;
    records.sort((left, right) => {
      const a = left.revision.input;
      const b = right.revision.input;
      let comparison: number;
      if (order === 'amountAsc' || order === 'amountDesc') {
        const x = BigInt(amount(left));
        const y = BigInt(amount(right));
        comparison = x < y ? -1 : x > y ? 1 : 0;
      } else if (order === 'dateAsc' || order === 'dateDesc') {
        comparison = a.startsOn.localeCompare(b.startsOn);
      } else {
        comparison = a.name.localeCompare(b.name);
      }
      return (
        direction * comparison || a.name.localeCompare(b.name) || left.id.localeCompare(right.id)
      );
    });
  }
  return { items: records.slice((page - 1) * pageSize, page * pageSize), total: records.length };
}
