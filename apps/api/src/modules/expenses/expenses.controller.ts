import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentSession } from '../identity/http/access.js';
import type { SessionRecord } from '../identity/application/identity.ports.js';
import { parseFinancial, resourceId } from '../../shared/application/financial-input.js';
import {
  CsrfHeader,
  FinancialApi,
  MoneyDto,
  MoneyInputDto,
  PageDto,
} from '../../shared/http/financial.dto.js';
import {
  createExpense,
  editExpense,
  deleteExpense,
  listExpenses,
  expenseCategories,
  positiveExpenseCents,
} from './expense.js';
import { ExpensesService } from './expenses.service.js';

class ExpenseFieldsDto {
  @ApiProperty({ type: String, minLength: 1, maxLength: 120 }) name!: string;
  @ApiProperty({ type: String, enum: [...expenseCategories] })
  category!: (typeof expenseCategories)[number];
}
class ExpenseAmountInputDto extends MoneyInputDto {
  @ApiProperty({ type: String, pattern: positiveExpenseCents.source, maxLength: 15 })
  declare minorUnits: string;
}
class ExpenseInputDto extends ExpenseFieldsDto {
  @ApiPropertyOptional({
    type: String,
    format: 'date',
    description:
      'Spending date within the expense month. Omit on edit to preserve the stored date.',
  })
  date?: string;
  @ApiProperty({
    type: ExpenseAmountInputDto,
    description: 'Positive amount already spent, in workspace currency.',
  })
  amount!: ExpenseAmountInputDto;
}
class CreateExpenseDto extends ExpenseInputDto {
  @ApiProperty({ type: String, example: '2026-03' }) month!: string;
}
class EditExpenseDto extends ExpenseInputDto {
  @ApiProperty({ type: Number, minimum: 1 }) expectedVersion!: number;
}
class DeleteExpenseDto {
  @ApiProperty({ type: Number, minimum: 1 }) expectedVersion!: number;
}
class ExpenseIdDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
}
class ExpenseRecordDto extends ExpenseFieldsDto {
  @ApiProperty({ type: String, format: 'date', nullable: true }) date!: string | null;
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: MoneyDto }) amount!: MoneyDto;
  @ApiProperty({ type: Number }) version!: number;
}
class MonthlyExpensesDto extends PageDto {
  @ApiProperty({ type: [ExpenseRecordDto] }) items!: ExpenseRecordDto[];
  @ApiProperty({ type: MoneyDto }) totalSpent!: MoneyDto;
}

@FinancialApi()
@ApiTags('expenses')
@Controller('expenses')
export class ExpensesController {
  constructor(@Inject(ExpensesService) private readonly expenses: ExpensesService) {}

  @Get()
  @ApiQuery({ name: 'month', type: String, example: '2026-03' })
  @ApiQuery({ name: 'page', type: Number, required: false })
  @ApiQuery({ name: 'pageSize', type: Number, required: false })
  @ApiOkResponse({
    type: MonthlyExpensesDto,
    description:
      'Expenses by spending date, newest first, with undated entries last. Ties are ordered by name and ID.',
  })
  list(
    @CurrentSession() session: SessionRecord,
    @Query() query: unknown,
  ): Promise<MonthlyExpensesDto> {
    return this.expenses.list(session.user.id, parseFinancial(listExpenses, query));
  }

  @Post()
  @CsrfHeader()
  @ApiBody({ type: CreateExpenseDto })
  @ApiCreatedResponse({ type: ExpenseIdDto })
  create(@CurrentSession() session: SessionRecord, @Body() body: unknown) {
    return this.expenses.create(session.user.id, parseFinancial(createExpense, body));
  }

  @Patch(':id')
  @CsrfHeader()
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiBody({ type: EditExpenseDto })
  edit(@CurrentSession() session: SessionRecord, @Param('id') id: string, @Body() body: unknown) {
    return this.expenses.edit(session.user.id, resourceId(id), parseFinancial(editExpense, body));
  }

  @Delete(':id')
  @CsrfHeader()
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiBody({ type: DeleteExpenseDto })
  remove(@CurrentSession() session: SessionRecord, @Param('id') id: string, @Body() body: unknown) {
    return this.expenses.remove(
      session.user.id,
      resourceId(id),
      parseFinancial(deleteExpense, body).expectedVersion,
    );
  }
}
