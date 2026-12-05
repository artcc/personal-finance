import { Prisma } from '../../../generated/prisma/client.js';
import type { ListInput } from '../../../shared/application/financial-input.js';
import { daysInMonth } from '../../../shared/domain/calendar.js';
import type { FinancialTransaction } from '../../../shared/infrastructure/financial-write.js';
import type { FinancingSums } from '../domain/financing-totals.js';

export async function financingListSummary(
  transaction: FinancialTransaction,
  userId: string,
  query: ListInput,
  month: string,
) {
  const search = `%${query.q}%`;
  const firstDay = `${month}-01`;
  const lastDay = `${month}-${daysInMonth(month)}`;
  const monthNumber = Number(month.slice(5));
  // Select the effective revision first: an expired revision must not reactivate its predecessor.
  // Historical revisions from before a plan was linked can still be annual.
  const [summary] = await transaction.$queryRaw<
    (FinancingSums & { pageIds: string[]; total: number })[]
  >`
    WITH matches AS NOT MATERIALIZED (
      SELECT id, user_id, name, planning_source_id, original_principal_cents
      FROM financings
      WHERE user_id = ${userId}::uuid
        ${query.includeArchived ? Prisma.empty : Prisma.sql`AND (archived_from_month IS NULL OR archived_from_month > ${month})`}
        ${query.q ? Prisma.sql`AND (name ILIKE ${search} OR lender ILIKE ${search})` : Prisma.empty}
    )
    SELECT ARRAY(
             SELECT id::text FROM matches ORDER BY name, matches.id
             LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}
           ) AS "pageIds",
           count(*)::int AS total,
           sum(f.original_principal_cents)::text AS principal,
           count(f.original_principal_cents)::int AS "principalCount",
           sum(b.amount_cents)::text AS debt,
           count(b.amount_cents)::int AS "debtCount",
           coalesce(sum(CASE
             WHEN r.frequency = 'annual' THEN r.amount_cents / 12
               + (r.amount_cents % 12 >= ${monthNumber})::int
             ELSE r.amount_cents
           END), 0)::text AS charges
    FROM matches f
    JOIN commitment_sources s ON s.id = f.planning_source_id AND s.user_id = f.user_id
    LEFT JOIN LATERAL (
      SELECT amount_cents, starts_on, ends_on, input->>'frequency' AS frequency
      FROM commitment_revisions
      WHERE source_id = s.id AND user_id = f.user_id AND effective_from_month <= ${month}
      ORDER BY effective_from_month DESC, version DESC LIMIT 1
    ) r ON (s.archived_from_month IS NULL OR s.archived_from_month > ${month})
      AND r.starts_on <= ${lastDay}::date AND (r.ends_on IS NULL OR r.ends_on >= ${firstDay}::date)
    LEFT JOIN LATERAL (
      SELECT amount_cents FROM financing_balances
      WHERE financing_id = f.id AND user_id = f.user_id
      ORDER BY as_of DESC, sequence DESC LIMIT 1
    ) b ON true`;
  if (!summary) throw new Error('Missing financing list summary');
  return summary;
}
