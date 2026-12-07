import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { clearWorkspace } from '../../../shared/infrastructure/clear-workspace.js';
import type { FinancialTransaction } from '../../../shared/infrastructure/financial-write.js';
import { FinancialError } from '../../../shared/domain/financial-error.js';
import { DatabaseService } from '../../../shared/database.service.js';
import {
  financialWrite,
  financialEvent,
  jsonInput,
  sqlDate,
  workspaceIsEmpty,
} from '../../../shared/infrastructure/financial-write.js';
import type { DataStore } from '../application/data.port.js';
import { DataFileError, documentCounts } from '../application/document.js';
import type { FinancialDocument } from '../application/document.js';
import { remapData } from '../application/remap-document.js';
import { readExport } from './export-data.js';

async function deletionVersion(transaction: FinancialTransaction, userId: string) {
  // Financial changes append events. Include an event identifier so a reset
  // followed by a new workspace of the same size cannot reuse a confirmation.
  const [stamp] = await transaction.$queryRaw<{ count: bigint; marker: string | null }[]>`
    SELECT count(*) AS count, max(id::text) AS marker FROM financial_events WHERE user_id = ${userId}::uuid`;
  if (!stamp) throw new Error('Missing workspace event summary');
  return createHash('sha256')
    .update(`${userId}:${stamp.count}:${stamp.marker ?? ''}`)
    .digest('hex');
}

async function replacementConfirmation(
  transaction: FinancialTransaction,
  userId: string,
  fingerprint: string,
) {
  const version = await deletionVersion(transaction, userId);
  return createHash('sha256').update(`replace:${version}:${fingerprint}`).digest('hex');
}

@Injectable()
export class PrismaDataStore implements DataStore {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}
  deletionVersion(userId: string) {
    return deletionVersion(this.database.client, userId);
  }
  clear(userId: string, version: string) {
    return financialWrite(
      this.database,
      userId,
      async (transaction) => {
        if (version !== (await deletionVersion(transaction, userId)))
          throw new FinancialError('VERSION_CONFLICT');
        await clearWorkspace(transaction, userId);
      },
      60_000,
    );
  }
  export(userId: string): Promise<FinancialDocument> {
    return this.database.client.$transaction((transaction) => readExport(transaction, userId), {
      isolationLevel: 'RepeatableRead',
      timeout: 60000,
    });
  }
  previewReplacement(userId: string, fingerprint: string): Promise<string | null> {
    return this.database.client.$transaction(
      async (transaction) =>
        (await workspaceIsEmpty(transaction, userId))
          ? null
          : replacementConfirmation(transaction, userId, fingerprint),
      {
        isolationLevel: 'RepeatableRead',
      },
    );
  }
  import(
    userId: string,
    document: FinancialDocument,
    fingerprint: string,
    replacementToken?: string,
  ): Promise<void> {
    return financialWrite(
      this.database,
      userId,
      async (transaction) => {
        if (replacementToken !== undefined) {
          if (
            replacementToken !== (await replacementConfirmation(transaction, userId, fingerprint))
          )
            throw new DataFileError('IMPORT_PREVIEW_CHANGED');
          await clearWorkspace(transaction, userId);
        } else if (!(await workspaceIsEmpty(transaction, userId)))
          throw new DataFileError('IMPORT_REQUIRES_EMPTY_WORKSPACE');
        const data = remapData(document.data);
        await transaction.expense.createMany({
          data: data.expenses.map((row) => ({
            ...row,
            userId,
            date: row.date ? sqlDate(row.date) : null,
            amountCents: BigInt(row.amountCents),
          })),
        });
        await transaction.account.createMany({
          data: data.accounts.map((row) => ({ ...row, userId, image: row.image ?? null })),
        });
        await transaction.space.createMany({
          data: data.spaces.map((row) => ({ ...row, userId })),
        });
        await transaction.incomeSource.createMany({
          data: data.incomeSources.map((row) => ({ ...row, userId, image: row.image ?? null })),
        });
        await transaction.incomeRevision.createMany({
          data: data.incomeRevisions.map((row) => ({
            ...row,
            userId,
            input: jsonInput(row.input),
            startsOn: sqlDate(row.startsOn),
            endsOn: row.endsOn === null ? null : sqlDate(row.endsOn),
            baseCents: BigInt(row.baseCents),
            vatCents: BigInt(row.vatCents),
            withholdingCents: BigInt(row.withholdingCents),
            commissionCents: BigInt(row.commissionCents),
            cashCents: BigInt(row.cashCents),
            reserveCents: BigInt(row.reserveCents),
            spendableCents: BigInt(row.spendableCents),
          })),
        });
        await transaction.commitmentSource.createMany({
          data: data.commitmentSources.map((row) => ({ ...row, userId })),
        });
        await transaction.commitmentRevision.createMany({
          data: data.commitmentRevisions.map((row) => ({
            ...row,
            userId,
            input: jsonInput(row.input),
            startsOn: sqlDate(row.startsOn),
            endsOn: row.endsOn === null ? null : sqlDate(row.endsOn),
            amountCents: BigInt(row.amountCents),
          })),
        });
        await transaction.commitmentInstallment.createMany({
          data: data.commitmentInstallments.map((row) => ({
            ...row,
            amountCents: BigInt(row.amountCents),
          })),
        });
        await transaction.financing.createMany({
          data: data.financings.map((row) => ({
            ...row,
            archivedFromMonth: row.archivedFromMonth ?? null,
            userId,
            originalPrincipalCents:
              row.originalPrincipalCents === null ? null : BigInt(row.originalPrincipalCents),
          })),
        });
        await transaction.financingBalance.createMany({
          data: data.financingBalances.map((row) => ({
            ...row,
            userId,
            asOf: sqlDate(row.asOf),
            amountCents: BigInt(row.amountCents),
          })),
        });
        await transaction.investment.createMany({
          data: data.investments.map((row) => ({
            ...row,
            userId,
            archivedFromMonth: row.archivedFromMonth ?? null,
          })),
        });
        await transaction.investmentEntry.createMany({
          data: data.investmentEntries.map((row) => ({
            ...row,
            userId,
            date: sqlDate(row.date),
            amountCents: row.amountCents === null ? null : BigInt(row.amountCents),
          })),
        });
        await transaction.investmentValuation.createMany({
          data: data.investmentValuations.map((row) => ({
            ...row,
            userId,
            asOf: sqlDate(row.asOf),
            amountCents: BigInt(row.amountCents),
          })),
        });
        await transaction.monthlyPlan.createMany({
          data: data.monthlyPlans.map((row) => ({ ...row, userId })),
        });
        await transaction.monthlyPlanRevision.createMany({
          data: data.monthlyPlanRevisions.map((row) => ({
            ...row,
            userId,
            snapshot: jsonInput(row.snapshot),
            summary: jsonInput(row.summary),
            expectedCashCents: BigInt(row.expectedCashCents),
            taxReserveCents: BigInt(row.taxReserveCents),
            chargesCents: BigInt(row.chargesCents),
            availabilityCents: BigInt(row.availabilityCents),
            allocatedCashCents: BigInt(row.allocatedCashCents),
            fundingGapCents: BigInt(row.fundingGapCents),
          })),
        });
        await transaction.financialEvent.createMany({
          data: data.financialEvents.map((row) => ({
            ...row,
            userId,
            payload: jsonInput(row.payload),
          })),
        });
        const total = Object.values(documentCounts(document)).reduce(
          (sum, count) => sum + count,
          0,
        );
        if (total > 0)
          await financialEvent(transaction, userId, 'data-portability', userId, 'json-imported', {
            formatVersion: document.formatVersion,
            exportedAt: document.exportedAt,
            fingerprint,
            counts: documentCounts(document),
          });
      },
      60000,
    );
  }
}
