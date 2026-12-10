import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import {
  IDENTITY_CLOCK,
  IDENTITY_STORE,
  PASSWORD_HASHER,
  RECOVERY_MAILER,
  TOKEN_CODEC,
} from './application/identity.ports.js';
import { IdentityService } from './application/identity.service.js';
import { PrismaIdentityStore } from './infrastructure/prisma-identity.store.js';
import { NodeTokenCodec, ScryptPasswordHasher } from './infrastructure/node-crypto.js';
import { AuthController } from './http/auth.controller.js';
import { AuthGuard } from './http/auth.guard.js';
import { RecoveryService } from './application/recovery.service.js';
import { RecoveryMailer } from './infrastructure/recovery-mailer.js';
import { IntegrationsController } from './http/integrations.controller.js';
import { CoinMarketCapIntegrationController } from './http/coinmarketcap-integration.controller.js';
import { McpAccess } from './infrastructure/mcp-access.js';

@Module({
  controllers: [AuthController, IntegrationsController, CoinMarketCapIntegrationController],
  providers: [
    McpAccess,
    IdentityService,
    RecoveryService,
    { provide: RECOVERY_MAILER, useClass: RecoveryMailer },
    { provide: IDENTITY_STORE, useClass: PrismaIdentityStore },
    { provide: PASSWORD_HASHER, useClass: ScryptPasswordHasher },
    { provide: TOKEN_CODEC, useClass: NodeTokenCodec },
    { provide: IDENTITY_CLOCK, useValue: () => new Date() },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [IdentityService],
})
export class IdentityModule {}
