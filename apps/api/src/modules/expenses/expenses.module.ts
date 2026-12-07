import { Module } from '@nestjs/common';
import { ExpensesController } from './expenses.controller.js';
import { ExpensesStore } from './expenses.port.js';
import { ExpensesService } from './expenses.service.js';
import { PrismaExpensesStore } from './prisma-expenses.store.js';

@Module({
  controllers: [ExpensesController],
  providers: [ExpensesService, { provide: ExpensesStore, useClass: PrismaExpensesStore }],
})
export class ExpensesModule {}
