import type { FinancialTransaction } from './financial-write.js';

// Call under the workspace write lock. Children with ON DELETE CASCADE
// follow their parent; remove planning links before the referenced sources.
export async function clearWorkspace(transaction: FinancialTransaction, userId: string) {
  const where = { userId };
  await transaction.expense.deleteMany({ where });
  await transaction.monthlyPlan.deleteMany({ where });
  await transaction.financing.deleteMany({ where });
  await transaction.investment.deleteMany({ where });
  await transaction.commitmentSource.deleteMany({ where });
  await transaction.incomeSource.deleteMany({ where });
  await transaction.space.deleteMany({ where });
  await transaction.account.deleteMany({ where });
  await transaction.financialEvent.deleteMany({ where });
}
