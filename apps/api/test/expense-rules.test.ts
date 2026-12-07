import { describe, expect, it, vi } from 'vitest';
import { FinancialClock } from '../dist/shared/application/financial-clock.js';
import { readEnvironment } from '../dist/shared/environment.js';
import { ExpensesService } from '../dist/modules/expenses/expenses.service.js';
import { createExpense } from '../dist/modules/expenses/expense.js';

describe('Recorded monthly spending', () => {
  const store = { list: vi.fn(), create: vi.fn(), edit: vi.fn(), remove: vi.fn() };
  const clock = new FinancialClock(
    readEnvironment({ NODE_ENV: 'test', DATABASE_URL: 'postgresql://unused@127.0.0.1:1/unused' }),
  );
  const expenses = new ExpensesService(store, clock);
  const record = {
    month: '2025-03',
    name: 'Fuel',
    category: 'fuel' as const,
    amount: { currency: 'EUR' as const, minorUnits: '8015' },
  };

  it('accepts actual positive spending and prevents recording a forecast or zero amount', () => {
    expenses.create('owner', record);
    expect(store.create).toHaveBeenCalledWith('owner', record);
    expect(() => expenses.create('owner', { ...record, month: '9999-12' })).toThrow(
      'FUTURE_RECORD_DATE',
    );
    expect(() =>
      expenses.create('owner', { ...record, amount: { ...record.amount, minorUnits: '0' } }),
    ).toThrow('INVALID_AMOUNT');
    expect(createExpense.safeParse({ ...record, category: 'unrecognised' }).success).toBe(false);
    expect(createExpense.safeParse({ ...record, month: '2025-13' }).success).toBe(false);
    expect(store.create).toHaveBeenCalledTimes(1);
  });

  it('does not increment an imported version beyond the exportable range', () => {
    expect(() =>
      expenses.edit('owner', 'id', { ...record, expectedVersion: 2_147_483_646 }),
    ).toThrow('INVALID_FINANCIAL_INPUT');
    expect(store.edit).not.toHaveBeenCalled();
  });

  it('accepts Unicode names only when the original text can be stored in PostgreSQL', () => {
    expect(createExpense.safeParse({ ...record, name: 'Café ☕ 🥐' }).success).toBe(true);
    for (const name of ['A\0B', 'A\ud800B', 'A\udfffB'])
      expect(createExpense.safeParse({ ...record, name }).success).toBe(false);
  });

  it('accepts a calendar date in the selected month and rejects future or mismatched dates', () => {
    vi.spyOn(clock, 'context').mockReturnValueOnce({ month: '2025-03', today: '2025-03-07' });
    expect(() => expenses.create('owner', { ...record, date: '2025-03-08' })).toThrow(
      'FUTURE_RECORD_DATE',
    );
    expect(() => expenses.create('owner', { ...record, date: '2025-02-28' })).toThrow(
      'INVALID_FINANCIAL_INPUT',
    );
    expect(createExpense.safeParse({ ...record, date: '2025-02-29' }).success).toBe(false);
    expenses.create('owner', { ...record, date: '2025-03-07' });
    expect(store.create).toHaveBeenCalledWith('owner', { ...record, date: '2025-03-07' });
  });
});
