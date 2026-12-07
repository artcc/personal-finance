import type { z } from 'zod';
import type { Money } from '../../shared/domain/money.js';
import type { createExpense, editExpense, expenseCategory, listExpenses } from './expense.js';

export type ExpenseCreate = z.output<typeof createExpense>;
export type ExpenseEdit = z.output<typeof editExpense>;
export type ExpenseQuery = z.output<typeof listExpenses>;
export interface ExpensePage extends ExpenseQuery {
  items: {
    id: string;
    version: number;
    name: string;
    category: z.output<typeof expenseCategory>;
    amount: Money;
    date: string | null;
  }[];
  total: number;
  totalSpent: Money;
}

export abstract class ExpensesStore {
  abstract list(userId: string, query: ExpenseQuery): Promise<ExpensePage>;
  abstract create(userId: string, input: ExpenseCreate): Promise<{ id: string }>;
  abstract edit(userId: string, id: string, input: ExpenseEdit): Promise<void>;
  abstract remove(userId: string, id: string, expectedVersion: number): Promise<void>;
}
