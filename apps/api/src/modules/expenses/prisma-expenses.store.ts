import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../shared/database.service.js';
import { aggregateMoney, cents, money } from '../../shared/domain/money.js';
import { FinancialError } from '../../shared/domain/financial-error.js';
import {
  financialWrite,
  financialEvent,
  calendarDate,
  sqlDate,
  type FinancialTransaction,
} from '../../shared/infrastructure/financial-write.js';
import { expenseCategory } from './expense.js';
import type { ExpensesStore, ExpenseCreate, ExpenseEdit, ExpenseQuery } from './expenses.port.js';

@Injectable()
export class PrismaExpensesStore implements ExpensesStore {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async list(userId: string, { month, page, pageSize }: ExpenseQuery) {
    const [records, [summary]] = await this.database.client.$transaction(
      [
        this.database.client.expense.findMany({
          where: { userId, month },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            id: true,
            name: true,
            category: true,
            version: true,
            amountCents: true,
            date: true,
          },
        }),
        // PostgreSQL sums bigint columns as numeric. Keep even very large totals exact.
        this.database.client.$queryRaw<{ count: number; cents: string }[]>`
        SELECT count(*)::int AS count, coalesce(sum(amount_cents), 0)::text AS cents
        FROM expenses WHERE user_id = ${userId}::uuid AND month = ${month}`,
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    if (!summary) throw new Error('Missing expense summary');
    return {
      month,
      page,
      pageSize,
      total: summary.count,
      items: records.map(({ amountCents, category, date, ...row }) => ({
        ...row,
        date: date && calendarDate(date),
        category: expenseCategory.parse(category),
        amount: money(amountCents),
      })),
      totalSpent: aggregateMoney(BigInt(summary.cents)),
    };
  }

  create(userId: string, input: ExpenseCreate) {
    return financialWrite(this.database, userId, async (tx) => {
      const { id } = await tx.expense.create({
        data: {
          userId,
          name: input.name,
          month: input.month,
          date: input.date ? sqlDate(input.date) : null,
          category: input.category,
          amountCents: cents(input.amount),
        },
      });
      await financialEvent(tx, userId, 'expense', id, 'created', input);
      return { id };
    });
  }

  edit(userId: string, id: string, input: ExpenseEdit) {
    return financialWrite(this.database, userId, async (tx) => {
      const { month } = await this.checkVersion(tx, userId, id, input.expectedVersion);
      if (input.date && input.date.slice(0, 7) !== month)
        throw new FinancialError('INVALID_FINANCIAL_INPUT');
      await tx.expense.update({
        where: { id, userId },
        data: {
          name: input.name,
          category: input.category,
          amountCents: cents(input.amount),
          version: { increment: 1 },
          ...(input.date && { date: sqlDate(input.date) }),
        },
      });
      await financialEvent(tx, userId, 'expense', id, 'updated', input);
    });
  }

  remove(userId: string, id: string, expectedVersion: number) {
    return financialWrite(this.database, userId, async (tx) => {
      await this.checkVersion(tx, userId, id, expectedVersion);
      await tx.expense.delete({ where: { id, userId } });
      await financialEvent(tx, userId, 'expense', id, 'deleted', { expectedVersion });
    });
  }

  private async checkVersion(
    tx: FinancialTransaction,
    userId: string,
    id: string,
    version: number,
  ) {
    const row = await tx.expense.findFirst({
      where: { id, userId },
      select: { version: true, month: true },
    });
    if (!row) throw new FinancialError('RECORD_NOT_FOUND');
    if (row.version !== version) throw new FinancialError('VERSION_CONFLICT');
    return row;
  }
}
