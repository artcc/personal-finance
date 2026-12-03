import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Inject, Injectable } from '@nestjs/common';
import { mergeMap } from 'rxjs';
import type { FastifyReply } from 'fastify';
import type { AuthenticatedRequest } from '../../modules/identity/http/access.js';
import { IdentityError } from '../../modules/identity/domain/identity-error.js';
import { currencyScope } from '../domain/currency.js';
import { DatabaseService } from '../database.service.js';
import { FinancialError } from '../domain/financial-error.js';

@Injectable()
export class CurrencyInterceptor implements NestInterceptor {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const session = request.identitySession;
    if (!session) throw new IdentityError('AUTH_REQUIRED');
    const { id, currency } = session.user;
    const response = currencyScope.run(currency, () => next.handle());
    if (request.method !== 'GET') return response;
    return response.pipe(
      mergeMap(async (value: unknown) => {
        // An empty workspace could switch denomination and acquire data between
        // authentication and this read. Never deliver its cents under the old label.
        // File downloads check the denomination inside their export snapshot.
        if (!http.getResponse<FastifyReply>().sent) {
          const owner = await this.database.client.user.findUniqueOrThrow({
            where: { id },
            select: { currency: true },
          });
          if (owner.currency !== currency) throw new FinancialError('VERSION_CONFLICT');
        }
        return value;
      }),
    );
  }
}
