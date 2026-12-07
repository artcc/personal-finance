import type { FinancialTransaction } from './financial-write.js';

export function monthExpenseTotals(tx: FinancialTransaction, userId: string, month: string) {
  // PostgreSQL sums bigint columns as numeric. Keep even very large totals exact.
  return tx.$queryRaw<{ count: number; cents: string; categories: string[] }[]>`
    SELECT count(*)::int AS count, coalesce(sum(amount_cents), 0)::text AS cents,
           coalesce(array_agg(DISTINCT category ORDER BY category), '{}') AS categories
    FROM expenses WHERE user_id = ${userId}::uuid AND month = ${month}`;
}
