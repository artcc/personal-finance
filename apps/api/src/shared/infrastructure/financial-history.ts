import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service.js';

@Injectable()
export class FinancialHistory {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  list(userId: string, page: number, pageSize: number, entityId?: string) {
    return this.database.client.financialEvent.findMany({
      where: { userId, ...(entityId && { entityId }) },
      select: {
        id: true,
        entityType: true,
        entityId: true,
        action: true,
        createdAt: true,
        payload: true,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
  }
}
