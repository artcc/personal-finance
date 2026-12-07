import { Inject, Injectable } from '@nestjs/common';
import { FinancialClock } from '../../shared/application/financial-clock.js';
import { parseFinancial, versionSchema } from '../../shared/application/financial-input.js';
import { validMonth } from '../../shared/domain/calendar.js';
import { FinancialError } from '../../shared/domain/financial-error.js';
import { cents, type Money } from '../../shared/domain/money.js';
import {
  ExpensesStore,
  type ExpenseCreate,
  type ExpenseEdit,
  type ExpenseQuery,
} from './expenses.port.js';

function assertSpent(amount: Money) {
  if (cents(amount) <= 0n) throw new FinancialError('INVALID_AMOUNT');
}

@Injectable()
export class ExpensesService {
  constructor(
    @Inject(ExpensesStore) private readonly store: ExpensesStore,
    @Inject(FinancialClock) private readonly clock: FinancialClock,
  ) {}

  list(userId: string, query: ExpenseQuery) {
    validMonth(query.month);
    return this.store.list(userId, query);
  }
  create(userId: string, input: ExpenseCreate) {
    if (validMonth(input.month) > this.clock.context().month)
      throw new FinancialError('FUTURE_RECORD_DATE');
    assertSpent(input.amount);
    return this.store.create(userId, input);
  }
  edit(userId: string, id: string, input: ExpenseEdit) {
    assertSpent(input.amount);
    // Imported records may already be at the highest portable version.
    parseFinancial(versionSchema, input.expectedVersion + 1);
    return this.store.edit(userId, id, input);
  }
  remove(userId: string, id: string, expectedVersion: number) {
    return this.store.remove(userId, id, expectedVersion);
  }
}
