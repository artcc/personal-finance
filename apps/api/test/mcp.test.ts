import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createApplication } from '../dist/bootstrap.js';
import { readEnvironment } from '../dist/shared/environment.js';
import { McpAccess } from '../dist/modules/identity/infrastructure/mcp-access.js';
import { IdentityError } from '../dist/modules/identity/domain/identity-error.js';
import { InvestmentsService } from '../dist/modules/investments/application/investments.service.js';
import { ExpensesService } from '../dist/modules/expenses/expenses.service.js';
import { DatabaseService } from '../dist/shared/database.service.js';

const origin = 'http://127.0.0.1:5173';
const url = '/api/v1/mcp';
let running: Awaited<ReturnType<typeof createApplication>>;
beforeEach(async () => {
  running = await createApplication(
    readEnvironment({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://unused@127.0.0.1:1/unused',
      APP_ORIGIN: origin,
    }),
  );
});
afterEach(async () => {
  await running.app.close();
});

describe('MCP transport and financial tools', () => {
  it('limits unauthenticated requests before looking up credentials', async () => {
    const request = () => running.app.inject({ method: 'GET', url });
    for (let i = 0; i < 240; i++) expect((await request()).statusCode).toBe(401);
    expect((await request()).statusCode).toBe(429);
  });
  it('rejects cookies as MCP credentials, untrusted origins, and bearer credentials on browser routes', async () => {
    const payload = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
    const inject = (headers: Record<string, string>) =>
      running.app.inject({ method: 'POST', url, headers, payload });
    expect((await inject({ cookie: 'pf_session=unused' })).statusCode).toBe(401);
    expect((await inject({ origin: 'https://other.example' })).statusCode).toBe(403);
    expect(
      (
        await running.app.inject({
          method: 'GET',
          url: '/api/v1/accounts',
          headers: { authorization: 'Bearer unused' },
        })
      ).statusCode,
    ).toBe(401);
  });

  it('connects an SDK client, enforces the current token on every call, and runs tools in the authenticated currency', async () => {
    const authenticate = vi
      .spyOn(running.app.get(McpAccess), 'authenticate')
      .mockResolvedValue({ userId: 'owner', currency: 'PLN', write: false });
    const findCurrency = vi.spyOn(
      running.app.get(DatabaseService).client.user,
      'findUniqueOrThrow',
    );
    const owner = { id: 'owner', createdAt: new Date(), currency: 'PLN' };
    findCurrency.mockResolvedValue(owner);
    const client = new Client({ name: 'test-client', version: '1' });
    const transport = new StreamableHTTPClientTransport(new URL(url, origin), {
      requestInit: { headers: { Authorization: 'Bearer fixture' } },
      fetch: async (input, init) => {
        const request = new Request(input, init);
        const body = await request.text();
        const response = await running.app.inject({
          method: request.method === 'GET' ? 'GET' : 'POST',
          url: new URL(request.url).pathname,
          headers: Object.fromEntries(request.headers),
          ...(body && { payload: body }),
        });
        return new Response(response.body || null, {
          status: response.statusCode,
          headers: { 'content-type': String(response.headers['content-type'] ?? '') },
        });
      },
    });
    try {
      await client.connect(transport);
      const read = await client.listTools();
      expect(read.tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);
      expect(read.tools.map((tool) => tool.name)).toContain('get_month_overview');
      expect(read.tools.map((tool) => tool.name)).toContain('list_expenses');
      expect(read.tools.map((tool) => tool.name)).toEqual(
        expect.arrayContaining(['get_investment', 'list_investments']),
      );
      await expect(client.callTool({ name: 'create_expense' })).rejects.toThrow();
      const refund = {
        kind: 'other',
        name: 'Refund',
        effectiveFromMonth: '2026-02',
        startsOn: '2026-02-01',
        endsOn: null,
        destination: { accountId: '3114b7f5-e7b4-4a2d-b3c8-7b6fc11fa2bb', spaceId: null },
        netAmount: { currency: 'PLN', minorUnits: '12537' },
        netSalary: null,
        base: null,
        hourlyRate: null,
        hours: null,
        vatRate: '0',
        withholdingRate: '0',
        commissionRate: '0',
      };
      expect(
        (await client.callTool({ name: 'preview_income', arguments: { input: refund } })).content,
      ).toEqual([
        {
          type: 'text',
          text: expect.stringContaining(
            '"spendableIncome":{"currency":"PLN","minorUnits":"12537"}',
          ),
        },
      ]);
      await expect(
        client.callTool({
          name: 'create_income',
          arguments: { input: refund, recurrence: 'once' },
        }),
      ).rejects.toThrow();
      expect((await client.callTool({ name: 'get_workspace_context' })).content).toEqual([
        { type: 'text', text: expect.stringContaining('"currency":"PLN"') },
      ]);
      await expect(client.callTool({ name: 'record_movement' })).rejects.toThrow();
      findCurrency.mockResolvedValueOnce({ ...owner, currency: 'EUR' });
      expect(await client.callTool({ name: 'get_workspace_context' })).toMatchObject({
        isError: true,
        content: [{ type: 'text', text: 'VERSION_CONFLICT' }],
      });
      authenticate.mockResolvedValue({ userId: 'owner', currency: 'PLN', write: true });
      const writable = (await client.listTools()).tools;
      expect(new Set(writable.map((tool) => tool.name)).size).toBe(writable.length);
      expect(writable.map((tool) => tool.name)).toContain('record_movement');
      expect(writable.map((tool) => tool.name)).toEqual(
        expect.arrayContaining([
          'create_expense',
          'edit_expense',
          'delete_expense',
          'create_income',
          'revise_income',
        ]),
      );
      const create = vi
        .spyOn(running.app.get(ExpensesService), 'create')
        .mockResolvedValue({ id: 'expense-id' });
      const expense = {
        name: 'Fuel',
        category: 'fuel',
        month: '2025-03',
        date: '2025-03-07',
        amount: { currency: 'PLN', minorUnits: '8015' },
      };
      expect(
        (
          await client.callTool({
            name: 'create_expense',
            arguments: { ...expense, userId: 'other' },
          })
        ).isError,
      ).toBe(true);
      expect(
        (
          await client.callTool({
            name: 'create_expense',
            arguments: { ...expense, amount: { currency: 'EUR', minorUnits: '8015' } },
          })
        ).isError,
      ).toBe(true);
      expect(create).not.toHaveBeenCalled();
      expect(
        (await client.callTool({ name: 'create_expense', arguments: expense })).isError,
      ).not.toBe(true);
      expect(create).toHaveBeenCalledWith('owner', expense);
      const write = vi
        .spyOn(running.app.get(InvestmentsService), 'writeEntry')
        .mockRejectedValue(new Error('private database details'));
      const args = {
        id: 'aafd35b0-f43e-4804-b434-a101386d83aa',
        expectedVersion: 7,
        input: {
          kind: 'contribution',
          date: '2026-01-01',
          amount: { currency: 'PLN', minorUnits: '2300' },
          quantity: null,
          note: null,
        },
      };
      expect(
        (
          await client.callTool({
            name: 'record_movement',
            arguments: { ...args, userId: 'other' },
          })
        ).isError,
      ).toBe(true);
      expect(write).not.toHaveBeenCalled();
      expect(await client.callTool({ name: 'record_movement', arguments: args })).toMatchObject({
        isError: true,
        content: [{ type: 'text', text: 'INTERNAL_ERROR' }],
      });
      expect(write).toHaveBeenCalledWith('owner', args.id, 7, args.input);
      expect(authenticate).toHaveBeenCalledWith('Bearer fixture');
      authenticate.mockRejectedValue(new IdentityError('AUTH_REQUIRED'));
      await expect(client.listTools()).rejects.toThrow();
    } finally {
      await client.close();
    }
  });
});
