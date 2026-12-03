import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service.js';
import { type Currency, workspaceCurrency } from '../domain/currency.js';
import { FinancialError } from '../domain/financial-error.js';
import { financialWrite, workspaceIsEmpty } from './financial-write.js';

@Injectable()
export class WorkspaceSettings {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  editable(userId: string): Promise<boolean> {
    return this.database.client.$transaction(
      (transaction) => workspaceIsEmpty(transaction, userId),
      {
        isolationLevel: 'RepeatableRead',
      },
    );
  }

  changeCurrency(userId: string, expected: Currency, currency: Currency): Promise<void> {
    return financialWrite(this.database, userId, async (transaction) => {
      if (expected !== workspaceCurrency()) throw new FinancialError('VERSION_CONFLICT');
      if (currency === expected) return;
      if (!(await workspaceIsEmpty(transaction, userId)))
        throw new FinancialError('CURRENCY_LOCKED');
      await transaction.user.update({ where: { id: userId }, data: { currency } });
    });
  }
}
