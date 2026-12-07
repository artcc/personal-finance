import { Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { HealthController } from './modules/system/health.controller.js';
import { ExpensesModule } from './modules/expenses/expenses.module.js';
import { HealthService } from './modules/system/health.service.js';
import { InfrastructureModule } from './shared/infrastructure.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { AccountsModule } from './modules/accounts/accounts.module.js';
import { IncomeModule } from './modules/income/income.module.js';
import { CommitmentsModule } from './modules/commitments/commitments.module.js';
import { PlanningModule } from './modules/planning/planning.module.js';
import { FinancingModule } from './modules/financing/financing.module.js';
import { InvestmentsModule } from './modules/investments/investments.module.js';
import { DataPortabilityModule } from './modules/data-portability/data-portability.module.js';
import { FinancialContextController } from './shared/http/financial-context.controller.js';
import { WorkspaceSettings } from './shared/infrastructure/workspace-settings.js';
import type { Environment } from './shared/environment.js';

import { RecordLifecycleController } from './shared/http/record-lifecycle.controller.js';
import { RecordLifecycle } from './shared/infrastructure/record-lifecycle.js';
import { FinancialHistory } from './shared/infrastructure/financial-history.js';

@Module({})
export class AppModule {
  static register(environment: Environment): DynamicModule {
    return {
      module: AppModule,
      imports: [
        InfrastructureModule.register(environment),
        IdentityModule,
        AccountsModule,
        IncomeModule,
        CommitmentsModule,
        ExpensesModule,
        PlanningModule,
        FinancingModule,
        InvestmentsModule,
        DataPortabilityModule,
      ],
      controllers: [HealthController, FinancialContextController, RecordLifecycleController],
      providers: [HealthService, WorkspaceSettings, RecordLifecycle, FinancialHistory],
    };
  }
}
