import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service.js';
import { FinancialError } from '../domain/financial-error.js';
import { validMonth } from '../domain/calendar.js';
import { financialWrite, financialEvent } from './financial-write.js';
import type { FinancialTransaction } from './financial-write.js';

export const resourceKinds = [
  'account',
  'space',
  'income',
  'commitment',
  'financing',
  'investment',
] as const;
export type ResourceKind = (typeof resourceKinds)[number];

async function usedBySnapshot(
  tx: FinancialTransaction,
  userId: string,
  kind: ResourceKind,
  id: string,
) {
  const destination = kind === 'account' || kind === 'space';
  const reference = destination ? { destination: { [`${kind}Id`]: id } } : { sourceId: id };
  const paths = destination
    ? ['allocations', 'incomes', 'charges']
    : [kind === 'income' ? 'incomes' : 'charges'];
  return tx.monthlyPlanRevision.findFirst({
    where: {
      userId,
      OR: paths.map((path) => ({ snapshot: { path: [path], array_contains: [reference] } })),
    },
    select: { id: true },
  });
}

@Injectable()
export class RecordLifecycle {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  remove(userId: string, kind: ResourceKind, id: string, version: number) {
    return financialWrite(this.database, userId, async (tx) => {
      const where = { id, userId };
      const select = { version: true };
      const record = await {
        account: () => tx.account.findFirst({ where, select }),
        space: () => tx.space.findFirst({ where, select: { version: true, accountId: true } }),
        income: () => tx.incomeSource.findFirst({ where, select }),
        commitment: () => tx.commitmentSource.findFirst({ where, select }),
        financing: () => tx.financing.findFirst({ where, select }),
        investment: () => tx.investment.findFirst({ where, select }),
      }[kind]();
      if (!record) throw new FinancialError('RECORD_NOT_FOUND');
      if (record.version !== version) throw new FinancialError('VERSION_CONFLICT');
      if (
        kind !== 'financing' &&
        kind !== 'investment' &&
        (await usedBySnapshot(tx, userId, kind, id))
      )
        throw new FinancialError('RECORD_IN_USE');
      const unusedDestination = {
        incomeRevisions: { none: {} },
        commitmentRevisions: { none: {} },
      };
      const deleted = await {
        account: () =>
          tx.account.deleteMany({
            where: { ...where, ...unusedDestination, spaces: { none: {} } },
          }),
        space: () => tx.space.deleteMany({ where: { ...where, ...unusedDestination } }),
        income: () =>
          tx.incomeSource.deleteMany({
            where: { ...where, revisions: { none: { version: { gt: 1 } } } },
          }),
        commitment: () =>
          tx.commitmentSource.deleteMany({
            where: {
              ...where,
              financing: null,
              investment: null,
              revisions: { none: { version: { gt: 1 } } },
            },
          }),
        financing: () => tx.financing.deleteMany({ where: { ...where, balances: { none: {} } } }),
        investment: () =>
          tx.investment.deleteMany({
            where: { ...where, entries: { none: {} }, valuations: { none: {} } },
          }),
      }[kind]();
      if (!deleted.count) throw new FinancialError('RECORD_IN_USE');
      if ('accountId' in record && typeof record.accountId === 'string')
        await tx.account.update({
          where: { id: record.accountId, userId },
          data: { version: { increment: 1 } },
        });
      await financialEvent(tx, userId, kind, id, 'deleted', { version });
    });
  }

  archiveAsset(
    userId: string,
    kind: 'financing' | 'investment',
    id: string,
    version: number,
    month: string,
    planningVersion: number | null,
  ) {
    validMonth(month);
    return financialWrite(this.database, userId, async (tx) => {
      const where = { id, userId };
      const asset =
        kind === 'financing'
          ? await tx.financing.findFirst({ where })
          : await tx.investment.findFirst({ where });
      if (!asset) throw new FinancialError('RECORD_NOT_FOUND');
      if (asset.version !== version) throw new FinancialError('VERSION_CONFLICT');
      if (asset.archivedFromMonth) throw new FinancialError('RESOURCE_ARCHIVED');
      if (asset.planningSourceId) {
        const source = await tx.commitmentSource.findFirst({
          where: { id: asset.planningSourceId, userId },
        });
        if (!source || source.version !== planningVersion)
          throw new FinancialError('VERSION_CONFLICT');
        if (!source.archivedFromMonth || source.archivedFromMonth > month) {
          await tx.commitmentSource.update({
            where: { id: source.id, userId },
            data: { archivedFromMonth: month, version: { increment: 1 } },
          });
          await financialEvent(tx, userId, 'commitment', source.id, 'archived', {
            month,
            expectedVersion: source.version,
          });
        }
      }
      const data = { archivedFromMonth: month, version: { increment: 1 } };
      if (kind === 'financing') await tx.financing.update({ where, data });
      else await tx.investment.update({ where, data });
      await financialEvent(tx, userId, kind, id, 'archived', { month, expectedVersion: version });
    });
  }
}
