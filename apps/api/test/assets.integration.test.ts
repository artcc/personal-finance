import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApplication } from '../dist/bootstrap.js';
import { readEnvironment } from '../dist/shared/environment.js';
import { DatabaseService } from '../dist/shared/database.service.js';
import type { CurrentSessionDto } from '../dist/modules/identity/http/auth.dto.js';
import type { AccountDto } from '../dist/modules/accounts/http/accounts.dto.js';
import type { CommitmentRecordDto } from '../dist/modules/commitments/http/commitments.dto.js';
import type {
  FinancingDto,
  FinancingsPageDto,
} from '../dist/modules/financing/http/financing.dto.js';
import type {
  InvestmentDto,
  InvestmentsPageDto,
  MovementsPageDto,
} from '../dist/modules/investments/http/investments.dto.js';
import type { MonthlyPlanDto } from '../dist/modules/planning/http/planning.dto.js';
import { money } from '../src/shared/domain/money.js';

const url = process.env['TEST_DATABASE_URL'];
if (!url || !new URL(url).pathname.endsWith('_test'))
  throw new Error('Asset tests require a disposable TEST_DATABASE_URL ending in _test.');
const origin = 'http://127.0.0.1:4173';
type Actor = { id: string; headers: { origin: string; cookie: string; 'x-csrf-token': string } };
let running: Awaited<ReturnType<typeof createApplication>>;
let first: Actor;
let second: Actor;
let account: AccountDto;
let source: CommitmentRecordDto;
let financing: FinancingDto;
let investment: InvestmentDto;
async function request(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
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
async function register(): Promise<Actor> {
  const response = await running.app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    headers: { origin },
    payload: {
      email: `${randomUUID()}@example.test`,
      displayName: 'Asset user',
      password: 'An asset fixture password 42',
    },
  });
  expect(response.statusCode).toBe(201);
  const data = response.json<CurrentSessionDto>();
  const raw = response.headers['set-cookie'];
  const cookie = Array.isArray(raw) ? raw[0] : raw;
  if (!cookie) throw new Error('Missing cookie');
  return {
    id: data.user.id,
    headers: { origin, cookie: cookie.split(';')[0] ?? '', 'x-csrf-token': data.csrfToken },
  };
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
  first = await register();
  second = await register();
  const result = await request('POST', 'accounts', {
    name: 'Asset account',
    currency: 'EUR',
    institution: null,
    reference: null,
  });
  expect(result.statusCode).toBe(201);
  account = result.json<AccountDto>();
  const created = await request('POST', 'commitments', {
    input: {
      name: 'Existing payment',
      kind: 'financing',
      frequency: 'monthly',
      amount: money(10000n),
      effectiveFromMonth: '2026-01',
      startsOn: '2026-01-01',
      endsOn: null,
      destination: { accountId: account.id, spaceId: null },
      dueDay: null,
      installments: [],
    },
  });
  expect(created.statusCode).toBe(201);
  source = created.json<CommitmentRecordDto>();
}, 30_000);
afterAll(async () => {
  await running?.app.close();
});

describe('Financing and investment integrity', () => {
  it('returns batched crypto quotes only for the current user’s investments', async () => {
    const createCrypto = async (name: string, ticker: string) => {
      const response = await request('POST', 'investments', {
        name,
        kind: 'crypto',
        ticker,
        platform: null,
        mode: 'units',
        planning: null,
      });
      expect(response.statusCode).toBe(201);
      return response.json<InvestmentDto>();
    };
    const ada = await createCrypto('Cardano', 'ADA');
    const adaAgain = await createCrypto('Cardano wallet', 'ADA');
    const bitcoin = await createCrypto('Bitcoin', 'BTC');
    const purchase = await request('POST', `investments/${ada.id}/entries`, {
      expectedVersion: ada.version,
      input: {
        date: '2026-01-02',
        kind: 'buy',
        quantity: '2',
        amount: money(100n),
        note: null,
      },
    });
    expect(purchase.statusCode).toBe(201);
    const upstream = {
      data: [
        {
          id: 2010,
          name: 'Cardano',
          symbol: 'ADA',
          slug: 'cardano',
          quotes: [{ symbol: 'EUR', price: 0.42, last_updated: '2026-12-10T12:00:00.000Z' }],
        },
        {
          id: 1,
          name: 'Bitcoin',
          symbol: 'BTC',
          slug: 'bitcoin',
          quotes: [{ symbol: 'EUR', price: 50000.25, last_updated: '2026-12-10T12:00:00.000Z' }],
        },
      ],
      status: { error_code: 0 },
    };
    const fetchMock = vi.fn(
      async (..._args: Parameters<typeof fetch>) =>
        new Response(JSON.stringify(upstream), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    try {
      const ids = [ada.id, adaAgain.id, bitcoin.id];
      const response = await request(
        'GET',
        `investments/crypto-quotes?investmentIds=${ids.join(',')}`,
      );
      expect(response.statusCode).toBe(200);
      const result = response.json<{
        configured: boolean;
        items: Array<{
          investmentId: string;
          ticker: string | null;
          quote: {
            unitPrice: string;
            currency: string;
            coinMarketCapId: number;
            estimatedValue: { currency: string; minorUnits: string } | null;
          } | null;
        }>;
      }>();
      expect(result.configured).toBe(true);
      expect(result.items.map((item) => item.investmentId)).toEqual(ids);
      expect(result.items.map((item) => item.quote?.unitPrice)).toEqual([
        '0.42',
        '0.42',
        '50000.25',
      ]);
      expect(result.items.every((item) => item.quote?.currency === 'EUR')).toBe(true);
      expect(result.items[0]?.quote?.estimatedValue).toEqual({ currency: 'EUR', minorUnits: '84' });
      expect(result.items[1]?.quote?.estimatedValue).toBeNull();
      expect(response.body).not.toContain('test-api-key');

      const [input, init] = fetchMock.mock.calls[0] ?? [];
      const url = new URL(String(input));
      expect(url.searchParams.get('symbol')).toBe('ADA,BTC');
      expect(url.searchParams.get('convert')).toBe('EUR');
      expect(new Headers(init?.headers).get('X-CMC_PRO_API_KEY')).toBe('test-api-key');

      const foreign = await request(
        'GET',
        `investments/crypto-quotes?investmentIds=${ada.id}`,
        null,
        second,
      );
      expect(foreign.statusCode).toBe(404);
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('records a retried MCP contribution exactly once at the original version', async () => {
    const owner = await register();
    const created = await request(
      'POST',
      'investments',
      {
        name: 'Retry fixture',
        kind: 'fund',
        mode: 'contributions',
        platform: null,
        ticker: null,
        planning: null,
      },
      owner,
    );
    expect(created.statusCode).toBe(201);
    const asset = created.json<InvestmentDto>();
    const activation = await request('POST', 'integrations/mcp', { write: true }, owner);
    expect(activation.statusCode).toBe(201);
    const record = () =>
      running.app.inject({
        method: 'POST',
        url: '/api/v1/mcp',
        headers: {
          authorization: `Bearer ${activation.json().token}`,
          accept: 'application/json, text/event-stream',
        },
        payload: {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: 'record_movement',
            arguments: {
              id: asset.id,
              expectedVersion: asset.version,
              input: {
                date: '2026-01-02',
                kind: 'contribution',
                quantity: null,
                amount: money(1250n),
                note: null,
              },
            },
          },
        },
      });
    const results = (await Promise.all([record(), record()])).map((r) => r.json().result);
    expect(results.filter((result) => !result.isError)).toHaveLength(1);
    expect(results.find((result) => result.isError)?.content[0].text).toBe('VERSION_CONFLICT');
    expect(
      (await request('GET', `investments/${asset.id}`, null, owner)).json<InvestmentDto>().summary
        .moneyIn,
    ).toEqual(money(1250n));
  });
  it('links one financing without duplicating its planning commitment', async () => {
    const body = {
      name: 'Loan',
      lender: 'Example lender',
      originalPrincipal: money(100000n),
      planning: { sourceId: source.id, expectedVersion: source.version, definition: null },
    };
    const result = await request('POST', 'financings', body);
    expect(result.statusCode).toBe(201);
    financing = result.json<FinancingDto>();
    expect(
      await running.app
        .get(DatabaseService)
        .client.commitmentSource.count({ where: { userId: first.id } }),
    ).toBe(1);
    expect((await request('POST', 'financings', body)).statusCode).toBe(409);
    expect(
      (
        await request('POST', `commitments/${source.id}/revisions`, {
          expectedVersion: source.version,
          input: { ...source.revision.input, kind: 'fixed' },
        })
      ).statusCode,
    ).toBe(409);
    expect((await request('GET', `financings/${financing.id}`, null, second)).statusCode).toBe(404);
  });
  it('preserves dated debt reports without calculating amortization', async () => {
    const report = await request('POST', `financings/${financing.id}/balances`, {
      expectedVersion: financing.version,
      asOf: '2026-01-02',
      amount: money(95000n),
    });
    expect(report.statusCode).toBe(201);
    financing = report.json<FinancingDto>();
    expect(financing.latestDebt?.amount.minorUnits).toBe('95000');
    const older = await request('POST', `financings/${financing.id}/balances`, {
      expectedVersion: financing.version,
      asOf: '2026-01-01',
      amount: money(100000n),
    });
    expect(older.statusCode).toBe(201);
    financing = older.json<FinancingDto>();
    expect(financing.latestDebt?.amount.minorUnits).toBe('95000');
    expect(financing.planning.definition.amount.minorUnits).toBe('10000');
  });
  it('creates an optional contribution plan atomically and keeps actual purchases separate', async () => {
    const result = await request('POST', 'investments', {
      name: 'Units asset',
      platform: null,
      ticker: 'UNIT',
      kind: 'crypto',
      mode: 'units',
      planning: {
        sourceId: null,
        expectedVersion: null,
        definition: {
          ...source.revision.input,
          name: 'Investment plan',
          kind: 'investment',
          amount: money(5000n),
        },
      },
    });
    expect(result.statusCode).toBe(201);
    investment = result.json<InvestmentDto>();
    expect(investment.summary.moneyIn).toEqual(money(0n));
    const plan = await request('POST', 'monthly-plans', { month: '2026-02' });
    expect(plan.statusCode).toBe(200);
    const snapshot = plan.json<MonthlyPlanDto>();
    expect(snapshot.summary.planningCharges.minorUnits).toBe('15000');
    const buy = await request('POST', `investments/${investment.id}/entries`, {
      expectedVersion: investment.version,
      input: { date: '2026-01-02', kind: 'buy', quantity: '2', amount: money(20000n), note: null },
    });
    expect(buy.statusCode).toBe(201);
    investment = buy.json<InvestmentDto>();
    expect(investment.summary.units).toBe('2');
    expect((await request('GET', 'monthly-plans?month=2026-02')).json<MonthlyPlanDto>()).toEqual(
      snapshot,
    );
  });
  it('keeps the effective financing payment when a future revision is scheduled', async () => {
    const revised = await request('POST', `commitments/${source.id}/revisions`, {
      expectedVersion: source.version,
      input: { ...source.revision.input, effectiveFromMonth: '2027-01', amount: money(12000n) },
    });
    expect(revised.statusCode).toBe(201);
    for (const [month, expected] of [
      ['2026-12', '10000'],
      ['2027-01', '12000'],
    ] as const) {
      const response = await request('GET', `financings?month=${month}`);
      expect(response.statusCode).toBe(200);
      const { items, totals } = response.json<FinancingsPageDto>();
      const payment = items[0]?.planning;
      expect(totals).toEqual({
        monthlyCharge: money(BigInt(expected)),
        reportedDebt: money(95000n),
        debtCount: 1,
        originalPrincipal: money(100000n),
        principalCount: 1,
      });
      expect(payment?.active).toBe(true);
      expect(payment?.monthlyCharge.minorUnits).toBe(expected);
    }
  });
  it('paginates financing details independently of the filtered totals and historical charges', async () => {
    const annual = await request('POST', 'commitments', {
      input: {
        ...source.revision.input,
        frequency: 'annual',
        amount: money(10001n),
        installments: [{ month: 6, day: 1, amount: money(10001n) }],
      },
    });
    expect(annual.statusCode).toBe(201);
    const original = annual.json<CommitmentRecordDto>();
    const monthly = await request('POST', `commitments/${original.id}/revisions`, {
      expectedVersion: original.version,
      input: { ...source.revision.input, effectiveFromMonth: '2027-01', startsOn: '2027-02-01' },
    });
    expect(monthly.statusCode).toBe(201);
    const created = await request('POST', 'financings', {
      name: 'Bicycle',
      lender: 'Loan partner',
      originalPrincipal: null,
      planning: {
        sourceId: original.id,
        expectedVersion: monthly.json<CommitmentRecordDto>().version,
        definition: null,
      },
    });
    expect(created.statusCode).toBe(201);
    const list = async (filters: string, actor = first) => {
      const response = await request('GET', `financings?pageSize=1&${filters}`, null, actor);
      expect(response.statusCode).toBe(200);
      return response.json<FinancingsPageDto>();
    };
    const firstPage = await list('month=2026-01&q=LOAN');
    expect(firstPage).toMatchObject({
      total: 2,
      items: [{ name: 'Bicycle', planning: { monthlyCharge: money(834n) } }],
      totals: {
        monthlyCharge: money(10834n),
        originalPrincipal: money(100000n),
        reportedDebt: money(95000n),
        principalCount: 1,
        debtCount: 1,
      },
    });
    const secondPage = await list('month=2026-01&q=LOAN&page=2');
    expect(secondPage.items.map((item) => item.name)).toEqual(['Loan']);
    expect(secondPage.totals).toEqual(firstPage.totals);
    expect(await list('month=2026-01&q=LOAN&page=3')).toMatchObject({
      items: [],
      totals: firstPage.totals,
    });
    expect(await list('month=2026-06&q=Bicycle')).toMatchObject({
      total: 1,
      totals: { monthlyCharge: money(833n), originalPrincipal: null, reportedDebt: null },
    });
    for (const month of ['2025-12', '2027-01']) {
      expect(await list(`month=${month}&q=Bicycle`)).toMatchObject({
        items: [{ planning: { active: false, definition: { frequency: 'monthly' } } }],
        totals: { monthlyCharge: money(0n) },
      });
    }
    expect(await list('month=2026-01&q=LOAN', second)).toMatchObject({
      total: 0,
      items: [],
      totals: { monthlyCharge: money(0n), reportedDebt: null },
    });
  });
  it('lists only owned visible kinds independently of search, kind and page', async () => {
    const create = async (name: string, kind: InvestmentDto['kind']) => {
      const response = await request(
        'POST',
        'investments',
        {
          name,
          kind,
          ticker: null,
          platform: null,
          mode: 'contributions',
          planning: null,
          openingAmount: money(kind === 'pension' ? 200n : 400n),
        },
        second,
      );
      expect(response.statusCode).toBe(201);
      return response.json<InvestmentDto>();
    };
    await create('A fund', 'fund');
    const pension = await create('Z pension', 'pension');
    const list = async (filters: string) => {
      const response = await request(
        'GET',
        `investments?month=2029-01&pageSize=1${filters}`,
        null,
        second,
      );
      expect(response.statusCode).toBe(200);
      return response.json<InvestmentsPageDto>();
    };
    const page = await list('&page=2');
    expect(page.totals.moneyIn).toEqual(money(600n));
    expect(page.availableKinds.sort()).toEqual(['fund', 'pension']);
    expect(page.items.map((row) => row.kind)).toEqual(['pension']);
    expect(await list('&kind=pension&q=Z')).toMatchObject({
      total: 1,
      items: [{ id: pension.id }],
      totals: { moneyIn: money(200n) },
    });
    expect((await list('&kind=pension&q=missing')).availableKinds.sort()).toEqual([
      'fund',
      'pension',
    ]);
    expect(
      (
        await request(
          'POST',
          `records/investment/${pension.id}/archive`,
          {
            expectedVersion: pension.version,
            archivedFromMonth: '2029-01',
            planningVersion: null,
          },
          second,
        )
      ).statusCode,
    ).toBe(204);
    expect(await list('&kind=pension')).toMatchObject({ availableKinds: ['fund'], total: 0 });
    expect((await list('&includeArchived=true&kind=pension')).items[0]?.id).toBe(pension.id);
  });
  it('rejects overselling and cross-user movement changes without advancing the version', async () => {
    const input = {
      date: '2026-01-02',
      kind: 'sell',
      quantity: '3',
      amount: money(30000n),
      note: null,
    };
    expect(
      (
        await request('POST', `investments/${investment.id}/entries`, {
          expectedVersion: investment.version,
          input,
        })
      ).statusCode,
    ).toBe(422);
    expect(
      (await request('GET', `investments/${investment.id}`)).json<InvestmentDto>().version,
    ).toBe(investment.version);
    expect(
      (await request('GET', `investments/${investment.id}/entries`, null, second)).statusCode,
    ).toBe(404);
    const sale = await request('POST', `investments/${investment.id}/entries`, {
      expectedVersion: investment.version,
      input: { ...input, quantity: '1', amount: money(15000n) },
    });
    expect(sale.statusCode).toBe(201);
    investment = sale.json<InvestmentDto>();
    expect(investment.summary.units).toBe('1');
    expect(investment.summary.netCashFlow.minorUnits).toBe('5000');
  });
  it('corrects a same-day purchase atomically and rejects invalid voiding', async () => {
    const rows = (
      await request('GET', `investments/${investment.id}/entries`)
    ).json<MovementsPageDto>().items;
    const buy = rows.find((entry) => entry.kind === 'buy');
    if (!buy) throw new Error('Missing purchase');
    expect(
      (
        await request('POST', `investments/${investment.id}/entries/${buy.id}/void`, {
          expectedVersion: investment.version,
          reason: 'Invalid removal',
        })
      ).statusCode,
    ).toBe(422);
    const corrected = await request(
      'POST',
      `investments/${investment.id}/entries/${buy.id}/correct`,
      {
        expectedVersion: investment.version,
        reason: 'Correct the recorded quantity',
        input: { date: buy.date, kind: 'buy', quantity: '3', amount: money(30000n), note: null },
      },
    );
    expect(corrected.statusCode).toBe(201);
    investment = corrected.json<InvestmentDto>();
    expect(investment.summary.units).toBe('2');
    const history = (
      await request('GET', `investments/${investment.id}/entries`)
    ).json<MovementsPageDto>().items;
    expect(history.find((item) => item.id === buy.id)?.voidedAt).not.toBeNull();
    expect(history.find((item) => item.replacesId === buy.id)?.orderSequence).toBe(
      buy.orderSequence,
    );
    expect(
      (
        await request('POST', `investments/${investment.id}/valuations`, {
          expectedVersion: 1,
          asOf: '2026-01-02',
          amount: money(40000n),
        })
      ).statusCode,
    ).toBe(409);
  });
  it('keeps valuations manual and does not expose a realized-profit result', async () => {
    const response = await request('POST', `investments/${investment.id}/valuations`, {
      expectedVersion: investment.version,
      asOf: '2026-01-02',
      amount: money(40000n),
    });
    expect(response.statusCode).toBe(201);
    investment = response.json<InvestmentDto>();
    expect(investment.latestValuation?.amount.minorUnits).toBe('40000');
    expect(investment.summary).not.toHaveProperty('profit');
    expect(investment.summary).not.toHaveProperty('costBasis');
    expect(
      (
        await request('POST', `investments/${investment.id}/entries`, {
          expectedVersion: investment.version,
          input: {
            date: '2026-01-02',
            kind: 'sell',
            quantity: '1',
            amount: money(100n),
            commission: money(1n),
            note: null,
          },
        })
      ).statusCode,
    ).toBe(422);
  });
  it('rejects deleting used records and archives a financing with its linked payment atomically', async () => {
    const path = `records/financing/${financing.id}`;
    const latest = (await request('GET', `financings/${financing.id}`)).json<FinancingDto>();
    const body = {
      expectedVersion: latest.version,
      archivedFromMonth: '2029-01',
      planningVersion: latest.planning.version,
    };
    expect(
      (await request('DELETE', path, { expectedVersion: latest.version }, second)).statusCode,
    ).toBe(404);
    expect((await request('DELETE', path, { expectedVersion: latest.version })).statusCode).toBe(
      409,
    );
    expect(
      (
        await request('POST', `${path}/archive`, {
          ...body,
          planningVersion: body.planningVersion + 1,
        })
      ).statusCode,
    ).toBe(409);
    expect((await request('POST', `${path}/archive`, body)).statusCode).toBe(204);
    const after = (await request('GET', `financings/${financing.id}`)).json<FinancingDto>();
    expect(after.archivedFromMonth).toBe('2029-01');
    expect(after.planning.archivedFromMonth).toBe('2029-01');
    expect(after.latestDebt).toEqual(latest.latestDebt);
    const filter = 'financings?month=2029-01&q=Example%20lender';
    expect((await request('GET', filter)).json<FinancingsPageDto>().total).toBe(0);
    expect(
      (await request('GET', `${filter}&includeArchived=true`)).json<FinancingsPageDto>(),
    ).toMatchObject({
      total: 1,
      totals: { monthlyCharge: money(0n), reportedDebt: money(95000n) },
    });
  });
  it('deletes an unused account after verifying ownership and version', async () => {
    const created = (
      await request('POST', 'accounts', {
        name: 'Duplicate',
        currency: 'EUR',
        institution: null,
        reference: null,
      })
    ).json<AccountDto>();
    const path = `records/account/${created.id}`;
    expect(
      (await request('DELETE', path, { expectedVersion: created.version + 1 })).statusCode,
    ).toBe(409);
    expect((await request('DELETE', path, { expectedVersion: created.version })).statusCode).toBe(
      204,
    );
    expect((await request('DELETE', path, { expectedVersion: created.version })).statusCode).toBe(
      404,
    );
  });
  it('records only the confirmed opening and manual contributions, independently of the plan', async () => {
    const definition = {
      ...source.revision.input,
      name: 'Monthly deposits',
      kind: 'investment',
      amount: money(10000n),
      startsOn: '2020-01-01',
      effectiveFromMonth: '2020-01',
      endsOn: '2020-06-30',
    };
    const body = {
      name: 'Opening fixture',
      kind: 'fund',
      platform: null,
      ticker: null,
      mode: 'contributions',
      planning: { sourceId: null, expectedVersion: null, definition },
      openingAmount: money(50000n),
    };
    const estimate = await request('POST', 'investments/opening-estimate', {
      amount: definition.amount,
      startsOn: definition.startsOn,
      endsOn: definition.endsOn,
      dueDay: null,
    });
    expect(estimate.statusCode).toBe(200);
    expect(estimate.json()).toEqual(money(60000n));
    expect((await request('POST', 'investments', { ...body, mode: 'units' })).statusCode).toBe(422);
    const created = await request('POST', 'investments', body);
    expect(created.statusCode).toBe(201);
    const asset = created.json<InvestmentDto>();
    expect(asset.summary.moneyIn).toEqual(money(50000n));
    expect(asset.plannedThroughMonth).toEqual(money(60000n));
    const entries = (
      await request('GET', `investments/${asset.id}/entries`)
    ).json<MovementsPageDto>();
    expect(entries.items).toHaveLength(1);
    const opening = entries.items[0]!;
    expect(opening.kind).toBe('opening');
    const contribution = await request('POST', `investments/${asset.id}/entries`, {
      expectedVersion: asset.version,
      input: {
        date: opening.date,
        kind: 'contribution',
        quantity: null,
        amount: money(7500n),
        note: null,
      },
    });
    expect(contribution.statusCode).toBe(201);
    expect(contribution.json<InvestmentDto>().summary.moneyIn).toEqual(money(57500n));
    expect(contribution.json<InvestmentDto>().plannedThroughMonth).toEqual(money(60000n));
  });
});
