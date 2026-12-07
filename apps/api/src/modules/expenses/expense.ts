import { z } from 'zod';
import {
  listSchema,
  moneySchema,
  versionSchema,
} from '../../shared/application/financial-input.js';

export const expenseCategories = [
  'clothing',
  'school',
  'fuel',
  'gifts',
  'groceries',
  'health',
  'housing',
  'leisure',
  'other',
  'personalCare',
  'pets',
  'restaurants',
  'transport',
  'travel',
  'vehicleMaintenance',
] as const;
export const expenseCategory = z.enum(expenseCategories);
export type ExpenseCategory = (typeof expenseCategories)[number];
export const expenseMonth = z.string().regex(/^(19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/);
export const positiveExpenseCents = /^[1-9]\d{0,14}$/;
export const expenseName = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .refine((value) => !value.includes('\0') && !/\p{Surrogate}/u.test(value));
export const expenseFields = z.strictObject({
  name: expenseName,
  category: expenseCategory,
  date: z.iso.date().optional(),
  amount: moneySchema.extend({ minorUnits: z.string().regex(positiveExpenseCents) }),
});
export const createExpense = expenseFields.extend({ month: expenseMonth });
export const editExpense = expenseFields.extend({ expectedVersion: versionSchema });
export const deleteExpense = z.strictObject({ expectedVersion: versionSchema });
export const listExpenses = listSchema
  .pick({ page: true, pageSize: true })
  .extend({ month: expenseMonth });
