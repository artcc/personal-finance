import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { FastifyError, FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ErrorCode,
} from '@modelcontextprotocol/sdk/types.js';
import { McpAccess } from '../identity/infrastructure/mcp-access.js';
import { IdentityError } from '../identity/domain/identity-error.js';
import { AccountsService } from '../accounts/application/accounts.service.js';
import { IncomeService } from '../income/application/income.service.js';
import { CommitmentsService } from '../commitments/application/commitments.service.js';
import { PlanningService } from '../planning/application/planning.service.js';
import { FinancingService } from '../financing/application/financing.service.js';
import { InvestmentsService } from '../investments/application/investments.service.js';
import { InvestmentError } from '../investments/domain/movements.js';
import { PlanError } from '../planning/domain/plan.js';
import { FinancialError } from '../../shared/domain/financial-error.js';
import { FinancialClock } from '../../shared/application/financial-clock.js';
import { RecordLifecycle } from '../../shared/infrastructure/record-lifecycle.js';
import { FinancialHistory } from '../../shared/infrastructure/financial-history.js';
import {
  assertReadCurrency,
  WorkspaceSettings,
} from '../../shared/infrastructure/workspace-settings.js';
import { DatabaseService } from '../../shared/database.service.js';
import { currencies, currencyScope, workspaceCurrency } from '../../shared/domain/currency.js';
import { identifier, tool } from './tool.js';
import { createExpense, editExpense, deleteExpense, listExpenses } from '../expenses/expense.js';
import { ExpensesService } from '../expenses/expenses.service.js';
import { configurationTools } from './configuration-tools.js';
import { planningTools } from './planning-tools.js';
import { assetTools } from './asset-tools.js';

export function registerMcp(
  app: NestFastifyApplication,
  http: FastifyInstance,
  origin: string,
  version: string,
) {
  const access = app.get(McpAccess);
  const clock = app.get(FinancialClock);
  const history = app.get(FinancialHistory);
  const database = app.get(DatabaseService);
  const settings = app.get(WorkspaceSettings);
  const expenses = app.get(ExpensesService);
  const tools = [
    tool(
      'list_expenses',
      'Read a page of recorded expenses by spending date, newest first and undated last, and the total spent across the whole month.',
      'read',
      listExpenses,
      (user, args) => expenses.list(user, args),
    ),
    tool(
      'create_expense',
      'Record an amount already spent in the specified month, with its calendar date when known.',
      'write',
      createExpense,
      (user, args) => expenses.create(user, args),
    ),
    tool(
      'edit_expense',
      'Correct a recorded expense, including its spending date within the original month. Omit date to keep it.',
      'write',
      editExpense.extend(identifier),
      (user, { id, ...args }) => expenses.edit(user, id, args),
    ),
    tool(
      'delete_expense',
      'Delete one recorded expense at its observed version.',
      'write',
      deleteExpense.extend(identifier),
      (user, args) => expenses.remove(user, args.id, args.expectedVersion),
    ),
    tool(
      'set_workspace_currency',
      'Set the denomination of an empty financial workspace. Requires the observed current currency; never converts existing money.',
      'write',
      z.strictObject({ currency: z.enum(currencies), expectedCurrency: z.enum(currencies) }),
      (user, args) => settings.changeCurrency(user, args.expectedCurrency, args.currency),
    ),
    tool(
      'list_financial_events',
      'Read financial audit events, newest first. Optionally filter by record ID.',
      'read',
      z.strictObject({
        page: z.number().int().min(1).max(100000).default(1),
        pageSize: z.number().int().min(1).max(100).default(25),
        entityId: z.uuid().optional(),
      }),
      (user, args) => history.list(user, args.page, args.pageSize, args.entityId),
    ),
    tool(
      'get_workspace_context',
      'Read the workspace currency, current planning date and month.',
      'read',
      z.strictObject({}),
      () => ({ ...clock.context(), currency: workspaceCurrency() }),
    ),
    ...configurationTools(
      app.get(AccountsService),
      app.get(IncomeService),
      app.get(CommitmentsService),
    ),
    ...planningTools(app.get(PlanningService)),
    ...assetTools(app.get(FinancingService), app.get(InvestmentsService), app.get(RecordLifecycle)),
  ];
  http.setErrorHandler<FastifyError>((error, request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (error instanceof IdentityError)
      return reply
        .header('WWW-Authenticate', 'Bearer realm="personal-finance"')
        .code(401)
        .send({ error: { code: 'AUTH_REQUIRED' } });
    const status = error.statusCode ?? 500;
    if (status >= 400 && status < 500)
      return reply
        .code(status)
        .send({ error: { code: status === 429 ? 'MCP_RATE_LIMITED' : 'REQUEST_REJECTED' } });
    request.log.error({ requestId: request.id }, 'MCP request failed');
    return reply.code(500).send({ error: { code: 'INTERNAL_ERROR' } });
  });
  http.route({
    method: ['POST', 'GET', 'DELETE'],
    url: '/api/v1/mcp',
    bodyLimit: 520 * 1024,
    config: { rateLimit: { max: 240, timeWindow: '1 minute' } },
    async handler(request, reply) {
      reply.header('Cache-Control', 'no-store');
      if (request.headers.origin !== undefined && request.headers.origin !== origin)
        return reply.code(403).send({ error: { code: 'ORIGIN_REJECTED' } });
      const actor = await access.authenticate(request.headers.authorization);
      if (request.method !== 'POST') return reply.header('Allow', 'POST').code(405).send();
      if (Array.isArray(request.body))
        return reply.code(400).send({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32600, message: 'Batch requests are not supported' },
        });
      const available = tools.filter((item) => item.access === 'read' || actor.write);
      const server = new Server(
        { name: 'personal-finance', version },
        {
          capabilities: { tools: {} },
          instructions:
            'Use get_workspace_context for currency and date. Amounts use exact minor-unit strings. Read get_month_overview without generating a plan. For version conflicts read the current record before deciding whether to retry. Never blindly retry creation after an unknown outcome.',
        },
      );
      server.setRequestHandler(ListToolsRequestSchema, () => ({
        tools: available.map((item) => item.definition),
      }));
      server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
        const item = available.find((item) => item.definition.name === params.name);
        if (!item) throw new McpError(ErrorCode.InvalidParams, 'Unknown tool');
        try {
          const result = await currencyScope.run(actor.currency, () =>
            item.call(actor.userId, params.arguments ?? {}),
          );
          if (item.access === 'read')
            await assertReadCurrency(database, actor.userId, actor.currency);
          return { content: [{ type: 'text', text: JSON.stringify(result ?? { ok: true }) }] };
        } catch (error) {
          const known =
            error instanceof FinancialError ||
            error instanceof PlanError ||
            error instanceof InvestmentError;
          if (!known)
            request.log.error(
              { requestId: request.id, tool: item.definition.name },
              'MCP tool failed',
            );
          return {
            isError: true,
            content: [{ type: 'text', text: known ? error.code : 'INTERNAL_ERROR' }],
          };
        }
      });
      const transport = new WebStandardStreamableHTTPServerTransport({
        enableJsonResponse: true,
      });
      try {
        await server.connect(transport);
        const headers = new Headers();
        for (const name of ['accept', 'content-type', 'mcp-protocol-version', 'mcp-session-id']) {
          const value = request.headers[name];
          if (typeof value === 'string') headers.set(name, value);
        }
        const response = await transport.handleRequest(
          new Request(new URL('/api/v1/mcp', origin), { method: 'POST', headers }),
          { parsedBody: request.body },
        );
        response.headers.forEach((value, name) => reply.header(name, value));
        return reply.code(response.status).send(await response.text());
      } finally {
        await server.close();
      }
    },
  });
}
