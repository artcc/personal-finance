import { randomUUID } from 'node:crypto';
import { detailedThumbnail } from './fixtures/account-thumbnail.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApplication } from '../dist/bootstrap.js';
import { readEnvironment } from '../dist/shared/environment.js';
import { DatabaseService } from '../dist/shared/database.service.js';
import type { CurrentSessionDto } from '../dist/modules/identity/http/auth.dto.js';
import type {
  AccountDto,
  AccountsPageDto,
  ArchivePreviewDto,
  SpaceDto,
} from '../dist/modules/accounts/http/accounts.dto.js';
import type {
  IncomeRecordDto,
  IncomePageDto,
  IncomeDetailDto,
} from '../dist/modules/income/http/income.dto.js';
import type {
  CommitmentRecordDto,
  CommitmentsPageDto,
} from '../dist/modules/commitments/http/commitments.dto.js';
import type { IncomeDefinition } from '../src/modules/income/domain/income.js';
import type { CommitmentDefinition } from '../src/modules/commitments/domain/commitment.js';
import { money } from '../src/shared/domain/money.js';

const url = process.env['TEST_DATABASE_URL'];
if (!url || !new URL(url).pathname.endsWith('_test'))
  throw new Error(
    'Financial integration tests require a disposable TEST_DATABASE_URL ending in _test.',
  );
const origin = 'http://127.0.0.1:4173';
type Actor = {
  session: CurrentSessionDto;
  headers: { cookie: string; origin: string; 'x-csrf-token': string };
};
let running: Awaited<ReturnType<typeof createApplication>>;
let first: Actor;
let second: Actor;
let account: AccountDto;
let alternative: AccountDto;
let foreign: AccountDto;
let space: SpaceDto;
let income: IncomeRecordDto;
let commitment: CommitmentRecordDto;
let incomeInput: IncomeDefinition;
let commitmentInput: CommitmentDefinition;

async function request(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  payload: object | null = null,
  actor = first,
) {
  return running.app.inject({
    method,
    url: `/api/v1/${path}`,
    headers: actor.headers,
    ...(payload === null ? {} : { payload }),
  });
}

beforeAll(async () => {
  running = await createApplication(
    readEnvironment({
      NODE_ENV: 'test',
      DATABASE_URL: url,
      APP_ORIGIN: origin,
      COINMARKETCAP_API_KEY: 'test-api-key',
    }),
  );
  const register = async (): Promise<Actor> => {
    const response = await running.app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      headers: { origin },
      payload: {
        email: `${randomUUID()}@example.test`,
        displayName: 'Financial test user',
        password: 'A financial fixture password 42',
      },
    });
    expect(response.statusCode).toBe(201);
    const session = response.json<CurrentSessionDto>();
    const raw = response.headers['set-cookie'];
    const header = Array.isArray(raw) ? raw[0] : raw;
    if (!header) throw new Error('Missing fixture cookie');
    return {
      session,
      headers: { origin, cookie: header.split(';')[0] ?? '', 'x-csrf-token': session.csrfToken },
    };
  };
  first = await register();
  second = await register();
  const create = async (name: string, actor: Actor) => {
    const response = await request(
      'POST',
      'accounts',
      { name, institution: null, reference: null, currency: 'EUR' },
      actor,
    );
    expect(response.statusCode).toBe(201);
    return response.json<AccountDto>();
  };
  account = await create('Main account', first);
  alternative = await create('Alternative account', first);
  foreign = await create('Other private account', second);
  const response = await request('POST', `accounts/${account.id}/spaces`, { name: 'Bills' });
  expect(response.statusCode).toBe(201);
  space = response.json<SpaceDto>();
  incomeInput = {
    name: 'Consulting',
    effectiveFromMonth: '2026-01',
    startsOn: '2026-01-01',
    endsOn: null,
    destination: { accountId: account.id, spaceId: null },
    kind: 'professional',
    netSalary: null,
    base: money(100000n),
    hourlyRate: null,
    hours: null,
    vatRate: '0.21',
    withholdingRate: '0.15',
    commissionRate: '0.10',
  };
  commitmentInput = {
    name: 'Annual insurance',
    effectiveFromMonth: '2026-01',
    startsOn: '2026-01-01',
    endsOn: null,
    destination: { accountId: account.id, spaceId: space.id },
    kind: 'fixed',
    frequency: 'annual',
    amount: money(10000n),
    dueDay: null,
    installments: [
      { month: 5, day: 20, amount: money(4000n) },
      { month: 11, day: 20, amount: money(6000n) },
    ],
  };
}, 30_000);

afterAll(async () => {
  await running?.app.close();
});

describe('User-scoped financial configuration and transactions', () => {
  it('reports server-level CoinMarketCap configuration without exposing the key', async () => {
    const response = await request('GET', 'integrations/coinmarketcap');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ configured: true });
    expect(response.body).not.toContain('test-api-key');
  });

  it('updates the live overview only for the month and owner of the recorded spending', async () => {
    const month = '2025-03';
    const overviewPath = `monthly-plans/overview?month=${month}`;
    const overview = await request('GET', overviewPath);
    expect(overview.statusCode).toBe(200);
    const fields = { name: 'Fuel', category: 'fuel', amount: money(8015n) };
    const create = (amount: string, category = 'fuel') =>
      request('POST', 'expenses', {
        ...fields,
        month,
        category,
        amount: { ...fields.amount, minorUnits: amount },
      });
    expect((await create('0')).statusCode).toBe(422);
    expect((await create('1', 'unknown')).statusCode).toBe(422);
    expect((await request('POST', 'expenses', { ...fields, month: '9999-12' })).statusCode).toBe(
      422,
    );
    const created = await create('8015');
    expect(created.statusCode).toBe(201);
    const path = `expenses/${created.json<{ id: string }>().id}`;
    expect((await create('1')).statusCode).toBe(201);
    const list = `expenses?month=${month}&pageSize=1`;
    expect((await request('GET', list)).json()).toMatchObject({
      total: 2,
      totalSpent: money(8016n),
    });
    expect((await request('GET', list, null, second)).json()).toMatchObject({
      items: [],
      totalSpent: money(0n),
    });
    expect((await request('GET', 'expenses?month=2025-04')).json()).toMatchObject({
      items: [],
      totalSpent: money(0n),
    });
    const edit = { ...fields, date: '2025-03-07', amount: money(9000n), expectedVersion: 1 };
    expect((await request('PATCH', path, { ...edit, date: '2025-04-01' })).statusCode).toBe(422);
    expect((await request('PATCH', path, edit, second)).statusCode).toBe(404);
    const writes = await Promise.all([request('PATCH', path, edit), request('PATCH', path, edit)]);
    expect(writes.map((r) => r.statusCode).sort()).toEqual([204, 409]);
    expect((await request('DELETE', path, { expectedVersion: 1 })).statusCode).toBe(409);
    expect((await request('GET', list)).json()).toMatchObject({ totalSpent: money(9001n) });
    expect((await request('GET', overviewPath)).json()).toEqual({
      ...overview.json(),
      recordedExpenses: money(9001n),
      recordedExpenseCategories: ['fuel'],
      totalMonthlyExpenses: money(9001n),
      availableAfterExpenses: money(-9001n),
    });
    expect((await request('DELETE', path, { expectedVersion: 2 })).statusCode).toBe(204);
    expect((await request('GET', list)).json()).toMatchObject({ total: 1, totalSpent: money(1n) });
    expect((await request('GET', overviewPath)).json()).toMatchObject({
      totalMonthlyExpenses: money(1n),
      availableAfterExpenses: money(-1n),
    });
    expect((await request('GET', overviewPath, null, second)).json()).toMatchObject({
      recordedExpenses: money(0n),
      recordedExpenseCategories: [],
    });
  });
  it('orders the whole month by spending date before pagination, with undated expenses last', async () => {
    const month = '2025-01';
    for (const [name, date] of [
      ['A receipt without a date', null],
      ['Earlier receipt', '2025-01-03'],
      ['Zoo', '2025-01-17'],
      ['Books', '2025-01-17'],
    ] as const) {
      const created = await request('POST', 'expenses', {
        month,
        name,
        category: 'other',
        amount: money(100n),
        ...(date && { date }),
      });
      expect(created.statusCode).toBe(201);
    }
    const list = `expenses?month=${month}&pageSize=2`;
    expect((await request('GET', list)).json()).toMatchObject({
      items: [{ name: 'Books' }, { name: 'Zoo' }],
    });
    expect((await request('GET', `${list}&page=2`)).json()).toMatchObject({
      items: [{ name: 'Earlier receipt' }, { name: 'A receipt without a date' }],
    });
  });
  it('issues one stable MCP token and isolates its reads, writes and revocation', async () => {
    const enable = () => request('POST', 'integrations/mcp', { write: true });
    const attempts = await Promise.all([enable(), enable()]);
    expect(attempts.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    const { id, token } = attempts
      .find((r) => r.statusCode === 201)!
      .json<{ id: string; token: string }>();
    const status = await request('GET', 'integrations/mcp');
    expect(status.json()).toMatchObject({ id, write: true, lastUsedAt: null });
    expect(status.body).not.toContain(token);
    const call = (name: string, args: object) =>
      running.app.inject({
        method: 'POST',
        url: '/api/v1/mcp',
        headers: {
          authorization: `Bearer ${token}`,
          accept: 'application/json, text/event-stream',
        },
        payload: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
      });
    expect((await call('list_accounts', {})).body).not.toContain(foreign.id);
    expect((await call('list_accounts', {})).body).toContain(account.id);
    const month = '2025-02';
    expect(
      (
        await request('POST', 'expenses', {
          month,
          name: 'Fuel',
          category: 'fuel',
          amount: money(2500n),
        })
      ).statusCode,
    ).toBe(201);
    const result = (await call('get_month_overview', { month })).json().result;
    expect(JSON.parse(result.content[0].text)).toMatchObject({
      recordedExpenses: money(2500n),
      recordedExpenseCategories: ['fuel'],
      totalMonthlyExpenses: money(2500n),
      availableAfterExpenses: money(-2500n),
    });
    expect(
      (await call('create_space', { accountId: foreign.id, name: 'Test' })).json().result,
    ).toMatchObject({ isError: true, content: [{ type: 'text', text: 'ACCOUNT_NOT_FOUND' }] });
    const revoke = (actor: Actor) =>
      running.app.inject({
        method: 'DELETE',
        url: `/api/v1/integrations/mcp/${id}`,
        headers: actor.headers,
      });
    expect((await revoke(second)).statusCode).toBe(409);
    expect((await revoke(first)).statusCode).toBe(204);
    expect((await call('list_accounts', {})).statusCode).toBe(401);
    const fresh = await enable();
    expect(fresh.json().token).not.toBe(token);
    expect((await revoke(first)).statusCode).toBe(409);
    expect((await call('list_accounts', {})).statusCode).toBe(401);
  });
  it('accepts detailed thumbnails on both account write routes', async () => {
    const image = await detailedThumbnail();
    expect(image.length).toBeGreaterThan(32 * 1024);
    const input = {
      name: 'Image account',
      currency: 'EUR',
      institution: null,
      reference: null,
      image,
    };
    const created = await request('POST', 'accounts', input);
    expect(created.statusCode).toBe(201);
    const record = created.json<AccountDto>();
    expect(record.image).toBe(image);
    const updated = await request('PATCH', `accounts/${record.id}`, {
      ...input,
      expectedVersion: record.version,
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json<AccountDto>().image).toBe(image);
  });
  it('locks currency after financial setup and rejects mismatched account input', async () => {
    expect(
      (
        await request('PUT', 'financial-context/currency', {
          expectedCurrency: 'EUR',
          currency: 'USD',
        })
      ).statusCode,
    ).toBe(409);
    expect(
      (
        await request('POST', 'accounts', {
          name: 'Wrong denomination',
          currency: 'USD',
          institution: null,
          reference: null,
        })
      ).statusCode,
    ).toBe(422);
    expect((await request('GET', 'financial-context/currency')).json()).toEqual({
      editable: false,
      currency: 'EUR',
    });
  });
  it('keeps account and space access private to their owner', async () => {
    const list = await request('GET', 'accounts?includeArchived=true', null, second);
    expect(list.json<AccountsPageDto>().items.map((item) => item.id)).toEqual([foreign.id]);
    expect((await request('GET', `accounts/${account.id}/spaces`, null, second)).statusCode).toBe(
      404,
    );
    expect(
      (
        await request(
          'PATCH',
          `spaces/${space.id}`,
          { name: 'Unauthorized', expectedVersion: 1 },
          second,
        )
      ).statusCode,
    ).toBe(404);
    const database = running.app.get(DatabaseService);
    await expect(
      database.client.space.create({
        data: {
          accountId: account.id,
          userId: second.session.user.id,
          name: 'Invalid relationship',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('rejects a foreign destination without creating a source or audit event', async () => {
    const database = running.app.get(DatabaseService);
    const before = await database.client.financialEvent.count({
      where: { userId: first.session.user.id },
    });
    const response = await request('POST', 'income-sources', {
      input: { ...incomeInput, destination: { accountId: foreign.id, spaceId: null } },
    });
    expect(response.statusCode).toBe(404);
    expect(
      await database.client.incomeSource.count({ where: { userId: first.session.user.id } }),
    ).toBe(0);
    expect(
      await database.client.financialEvent.count({ where: { userId: first.session.user.id } }),
    ).toBe(before);
  });

  it('persists exact income components and immutable effective-month revisions', async () => {
    const image = await detailedThumbnail();
    const created = await request('POST', 'income-sources', { input: incomeInput, image });
    expect(created.statusCode).toBe(201);
    income = created.json<IncomeRecordDto>();
    expect(income.image).toBe(image);
    expect(income.revision.input).not.toHaveProperty('image');
    expect(income.revision.calculation.expectedCash.minorUnits).toBe('96000');
    expect(income.revision.calculation.taxReserve.minorUnits).toBe('21000');
    incomeInput = {
      ...incomeInput,
      name: 'Teaching',
      effectiveFromMonth: '2026-05',
      base: money(200000n),
    };
    const changed = await request('POST', `income-sources/${income.id}/revisions`, {
      expectedVersion: income.version,
      input: incomeInput,
    });
    expect(changed.statusCode).toBe(201);
    income = changed.json<IncomeRecordDto>();
    expect(income.image).toBe(image);
    const april = (
      await request('GET', 'income-sources?month=2026-04&q=Consulting')
    ).json<IncomePageDto>();
    expect(april.items[0]?.calculation.expectedCash.minorUnits).toBe('96000');
    expect(april.totals).toEqual({
      spendableIncome: money(75000n),
    });
    const nextPage = (
      await request('GET', 'income-sources?month=2026-04&q=Consulting&page=2&pageSize=1')
    ).json<IncomePageDto>();
    expect(nextPage.items).toHaveLength(0);
    expect(nextPage.totals).toEqual(april.totals);
    expect(april.items[0]?.latestEffectiveFromMonth).toBe('2026-05');
    expect(april.items[0]?.revision.input.effectiveFromMonth).toBe('2026-01');
    const may = (
      await request('GET', 'income-sources?month=2026-05&q=Teaching')
    ).json<IncomePageDto>();
    expect(may.items[0]?.calculation.expectedCash.minorUnits).toBe('192000');
    expect(
      (await request('GET', 'income-sources?month=2026-05&q=Consulting')).json<IncomePageDto>()
        .total,
    ).toBe(0);
    expect(
      (await request('GET', 'income-sources?month=2026-05&kind=salary')).json<IncomePageDto>()
        .total,
    ).toBe(0);
    expect(
      (await request('GET', `income-sources/${income.id}`)).json<IncomeDetailDto>().history,
    ).toHaveLength(2);
    expect(
      (
        await request('POST', `income-sources/${income.id}/revisions`, {
          expectedVersion: 1,
          input: incomeInput,
        })
      ).statusCode,
    ).toBe(409);
    expect((await request('GET', `income-sources/${income.id}`, null, second)).statusCode).toBe(
      404,
    );
  });

  it('keeps a one-month entry out of later months and recurring sources', async () => {
    const response = await request('POST', 'income-entries', {
      image: await detailedThumbnail(),
      input: {
        ...incomeInput,
        name: 'One-month bonus',
        kind: 'salary',
        effectiveFromMonth: '2026-04',
        startsOn: '2026-04-10',
        netSalary: money(50000n),
        base: null,
        vatRate: '0',
        withholdingRate: '0',
        commissionRate: '0',
      },
    });
    expect(response.statusCode).toBe(201);
    const entry = response.json<IncomeRecordDto>();
    expect(entry.image).toBeTruthy();
    const cleared = await request('PATCH', `income-entries/${entry.id}`, {
      image: null,
      input: entry.revision.input,
      expectedVersion: entry.version,
    });
    expect(cleared.statusCode).toBe(200);
    expect(cleared.json<IncomeRecordDto>().image).toBeNull();
    const bonusMonth = (await request('GET', 'income-entries?month=2026-04')).json<IncomePageDto>();
    expect(bonusMonth.items.map((item) => item.id)).toContain(entry.id);
    expect(bonusMonth.totals).toEqual({
      spendableIncome: money(50000n),
    });
    expect(
      (await request('GET', 'income-entries?month=2026-05')).json<IncomePageDto>().items,
    ).toHaveLength(0);
    expect(
      (await request('GET', 'income-sources?month=2026-04'))
        .json<IncomePageDto>()
        .items.map((item) => item.id),
    ).not.toContain(entry.id);
  });

  it('checks installment totals and keeps previews side-effect free', async () => {
    const database = running.app.get(DatabaseService);
    const invalid = await request('POST', 'commitments', {
      input: { ...commitmentInput, amount: money(11000n) },
    });
    expect(invalid.statusCode).toBe(422);
    expect(
      await database.client.commitmentSource.count({ where: { userId: first.session.user.id } }),
    ).toBe(0);
    const before = await database.client.financialEvent.count({
      where: { userId: first.session.user.id },
    });
    const preview = await request('POST', 'commitments/preview', {
      input: commitmentInput,
      month: '2026-11',
    });
    expect(preview.statusCode).toBe(200);
    expect(preview.json()).toMatchObject({
      monthlyCharge: { minorUnits: '833' },
      duePayments: [{ date: '2026-11-20', amount: { minorUnits: '6000' } }],
    });
    expect(
      await database.client.financialEvent.count({ where: { userId: first.session.user.id } }),
    ).toBe(before);
    const created = await request('POST', 'commitments', { input: commitmentInput });
    expect(created.statusCode).toBe(201);
    commitment = created.json<CommitmentRecordDto>();
    expect(commitment).toMatchObject({ accountName: account.name, spaceName: space.name });
  });

  it('keeps the all-category comparison private even when the selected category is empty', async () => {
    const path = 'commitments?month=2026-11&frequency=annual&category=housing';
    const own = await request('GET', path);
    expect(own.statusCode).toBe(200);
    expect(own.json<CommitmentsPageDto>()).toMatchObject({
      items: [],
      total: 0,
      totals: { annualAmount: money(0n) },
      categoryBreakdown: {
        total: money(10000n),
        categories: [{ category: 'other', amount: money(10000n), monthlyProvision: money(833n) }],
      },
    });
    const other = await request('GET', path, null, second);
    expect(other.statusCode).toBe(200);
    expect(other.json<CommitmentsPageDto>().categoryBreakdown).toEqual({
      total: money(0n),
      categories: [],
    });
  });

  it('requires future references to be reassigned before archiving their account and spaces', async () => {
    const firstPreview = (
      await request('POST', `accounts/${account.id}/archive-preview`, {
        archivedFromMonth: '2026-05',
      })
    ).json<ArchivePreviewDto>();
    expect(firstPreview.referenceCount).toBe(2);
    expect(
      (
        await request('POST', `accounts/${account.id}/archive`, {
          expectedVersion: firstPreview.expectedVersion,
          archivedFromMonth: '2026-05',
          spaceIds: firstPreview.spaceIds,
        })
      ).statusCode,
    ).toBe(409);
    incomeInput = { ...incomeInput, destination: { accountId: alternative.id, spaceId: null } };
    expect(
      (
        await request('POST', `income-sources/${income.id}/revisions`, {
          expectedVersion: income.version,
          input: incomeInput,
        })
      ).statusCode,
    ).toBe(201);
    commitmentInput = {
      ...commitmentInput,
      effectiveFromMonth: '2026-05',
      destination: { accountId: alternative.id, spaceId: null },
    };
    expect(
      (
        await request('POST', `commitments/${commitment.id}/revisions`, {
          expectedVersion: commitment.version,
          input: commitmentInput,
        })
      ).statusCode,
    ).toBe(201);
    for (const [month, accountName, spaceName] of [
      ['2026-04', account.name, space.name],
      ['2026-05', alternative.name, null],
    ] as const) {
      const page = (await request('GET', `commitments?month=${month}`)).json<CommitmentsPageDto>();
      expect(page.items.find((item) => item.id === commitment.id)).toMatchObject({
        accountName,
        spaceName,
      });
    }
    const reviewed = (
      await request('POST', `accounts/${account.id}/archive-preview`, {
        archivedFromMonth: '2026-05',
      })
    ).json<ArchivePreviewDto>();
    expect(reviewed.referenceCount).toBe(0);
    expect(
      (
        await request('POST', `accounts/${account.id}/archive`, {
          expectedVersion: reviewed.expectedVersion,
          archivedFromMonth: '2026-05',
          spaceIds: reviewed.spaceIds,
        })
      ).statusCode,
    ).toBe(204);
    const database = running.app.get(DatabaseService);
    expect(
      (await database.client.space.findUniqueOrThrow({ where: { id: space.id } }))
        .archivedFromMonth,
    ).toBe('2026-05');
    expect(
      (await request('GET', 'accounts?month=2026-04'))
        .json<AccountsPageDto>()
        .items.map((item) => item.id),
    ).toContain(account.id);
    expect(
      (await request('GET', 'accounts?month=2026-05'))
        .json<AccountsPageDto>()
        .items.map((item) => item.id),
    ).not.toContain(account.id);
  });

  it('rejects stale concurrent account edits and records only the successful change', async () => {
    const responses = await Promise.all(
      ['Reserve one', 'Reserve two'].map((name) =>
        request('PATCH', `accounts/${alternative.id}`, {
          expectedVersion: alternative.version,
          name,
          currency: 'EUR',
          institution: null,
          reference: null,
        }),
      ),
    );
    expect(responses.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    expect(
      await running.app
        .get(DatabaseService)
        .client.financialEvent.count({ where: { entityId: alternative.id, action: 'updated' } }),
    ).toBe(1);
  });
});
