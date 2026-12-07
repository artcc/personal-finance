import { randomUUID } from 'node:crypto';
import { test, expect, skipWelcomeGuide } from './fixtures';
import type { components } from '@personal-finance/api-client';
import auth from '../src/i18n/locales/es-ES/auth.json' with { type: 'json' };
import planning from '../src/i18n/locales/es-ES/planning.json' with { type: 'json' };
import finance from '../src/i18n/locales/es-ES/finance.json' with { type: 'json' };

test('the overview reads configured income and payments without saving a monthly plan', async ({
  page,
  baseURL,
}, testInfo) => {
  await page.goto('/register');
  await page.getByLabel(auth.name, { exact: true }).fill('Monthly planning user');
  await page.getByLabel(auth.email, { exact: true }).fill(`${randomUUID()}@example.test`);
  await page.getByLabel(auth.password, { exact: true }).fill('A monthly planning password 42');
  await page.getByLabel(auth.confirmation, { exact: true }).fill('A monthly planning password 42');
  await page.getByRole('button', { name: auth.registerAction, exact: true }).click();
  await skipWelcomeGuide(page);
  await expect(page.getByRole('heading', { name: planning.emptyTitle })).toBeVisible();
  const agenda = page
    .locator('details')
    .filter({ has: page.getByText(planning.weeklyPayments, { exact: true }) });
  await expect(agenda).toHaveCount(0);
  await expect(page.getByText(planning.zeroIncomeChartHint)).toBeVisible();
  await expect(page.getByRole('group', { name: planning.chartType })).toHaveCount(0);
  if (!baseURL) throw new Error('Missing browser base URL');
  const sessionResponse = await page.request.get(`${baseURL}/api/v1/auth/session`);
  expect(sessionResponse.status()).toBe(200);
  const session = (await sessionResponse.json()) as components['schemas']['CurrentSessionDto'];
  const headers = { origin: baseURL, 'x-csrf-token': session.csrfToken };
  const contextResponse = await page.request.get(`${baseURL}/api/v1/financial-context`);
  const context = (await contextResponse.json()) as components['schemas']['FinancialContextDto'];
  const accountResponse = await page.request.post(`${baseURL}/api/v1/accounts`, {
    headers,
    data: { name: 'Month account', currency: 'EUR', institution: null, reference: null },
  });
  expect(accountResponse.status()).toBe(201);
  const account = (await accountResponse.json()) as components['schemas']['AccountDto'];
  const period = {
    name: 'Salary fixture',
    effectiveFromMonth: context.month,
    startsOn: `${context.month}-01`,
    endsOn: null,
    destination: { accountId: account.id, spaceId: null },
  };
  const income = await page.request.post(`${baseURL}/api/v1/income-sources`, {
    headers,
    data: {
      input: {
        ...period,
        kind: 'salary',
        netSalary: { currency: 'EUR', minorUnits: '200000' },
        base: null,
        hourlyRate: null,
        hours: null,
        vatRate: '0',
        withholdingRate: '0',
        commissionRate: '0',
      },
    },
  });
  expect(income.status()).toBe(201);
  const costResponse = await page.request.post(`${baseURL}/api/v1/commitments`, {
    headers,
    data: {
      input: {
        ...period,
        name: 'Monthly cost fixture',
        kind: 'fixed',
        frequency: 'monthly',
        amount: { currency: 'EUR', minorUnits: '110000' },
        dueDay: null,
        installments: [],
      },
    },
  });
  expect(costResponse.status()).toBe(201);
  const cost = (await costResponse.json()) as components['schemas']['CommitmentRecordDto'];

  for (const [name, monthlyCents, annualCents] of [
    ['Bills', '3000', '24000'],
    ['Insurance', null, '12000'],
  ] as const) {
    const created = await page.request.post(`${baseURL}/api/v1/accounts/${account.id}/spaces`, {
      headers,
      data: { name },
    });
    expect(created.status()).toBe(201);
    const space = (await created.json()) as components['schemas']['SpaceDto'];
    const input = {
      ...cost.revision.input,
      destination: { accountId: account.id, spaceId: space.id },
    };
    if (monthlyCents) {
      const monthly = await page.request.post(`${baseURL}/api/v1/commitments`, {
        headers,
        data: {
          input: {
            ...input,
            name: `${name} monthly`,
            amount: { currency: 'EUR', minorUnits: monthlyCents },
          },
        },
      });
      expect(monthly.status()).toBe(201);
    }
    const amount = { currency: 'EUR', minorUnits: annualCents };
    const annual = await page.request.post(`${baseURL}/api/v1/commitments`, {
      headers,
      data: {
        input: {
          ...input,
          name: `${name} annual`,
          frequency: 'annual',
          amount,
          installments: [
            { month: Number(context.month.slice(5)), day: Number(context.today.slice(8)), amount },
          ],
        },
      },
    });
    expect(annual.status()).toBe(201);
  }

  for (const [name, category, minorUnits] of [
    ['Taxi', 'transport', '500'],
    ['Groceries', 'groceries', '2500'],
    ['Fuel', 'fuel', '1000'],
  ]) {
    const recorded = await page.request.post(`${baseURL}/api/v1/expenses`, {
      headers,
      data: {
        name,
        category,
        month: context.month,
        date: context.today,
        amount: { currency: 'EUR', minorUnits },
      },
    });
    expect(recorded.status()).toBe(201);
  }
  await page.reload();
  await expect(page.locator('.plan-hero-amount')).toContainText('800,00');
  const agendaSummary = agenda.locator('summary');
  await expect(agendaSummary).toContainText('360,00');
  await expect(agendaSummary).toContainText(planning.today);
  await expect(agenda.getByRole('list')).toBeHidden();
  await agendaSummary.press('Enter');
  await expect(agenda.getByRole('listitem')).toHaveCount(2);
  await expect(agenda.getByRole('listitem').filter({ hasText: 'Bills annual' })).toContainText(
    '240,00',
  );
  await agendaSummary.press('Space');
  await expect(agenda.getByRole('list')).toBeHidden();
  const metrics = page.locator('.plan-metrics');
  await expect(metrics.locator('.metric-share')).toHaveText([/60\s*% de tus ingresos/]);
  await expect(metrics.getByRole('heading')).toHaveText([
    planning.monthlyExpenses,
    planning.totalIncome,
    planning.totalInvestment,
  ]);
  await expect(metrics.locator('strong')).toContainText(['1.200,00', '2.000,00', '0,00']);
  const chartControls = page.getByRole('group', { name: planning.chartType });
  const pie = page.getByRole('img', { name: planning.pie, exact: true });
  await expect(pie.locator('path title').first()).toContainText(planning.costs);
  await expect(
    pie.locator('path title').filter({ hasText: planning.recordedExpenses }),
  ).toContainText('40,00');
  const legend = page.locator('.budget-legend-live');
  const expectedLabels = [
    planning.availability,
    planning.recordedExpenses,
    planning.totalInvestment,
    planning.costs,
    planning.annualPaymentProvision,
  ];
  await expect(legend.locator('dt')).toHaveText(expectedLabels);
  const amounts = legend.locator('dd:not([aria-hidden])');
  const pieAmounts = await amounts.allTextContents();
  await chartControls.getByRole('button', { name: planning.bars }).click();
  await expect(pie).toHaveCount(0);
  await expect(legend.locator('.budget-bar-track')).toHaveCount(5);
  const recordedRow = legend
    .locator('div')
    .filter({ has: page.getByText(planning.recordedExpenses, { exact: true }) });
  await expect(recordedRow.locator('.budget-share')).toHaveText(/2\s*%/);
  await expect(recordedRow.locator('.budget-bar-track')).toBeVisible();
  await expect(legend.locator('dt')).toHaveText(expectedLabels);
  const costs = legend
    .locator('div')
    .filter({ has: page.getByText(planning.costs, { exact: true }) });
  await expect(costs).toHaveAttribute('title', /1\.130,00/);
  await expect(costs.locator('.budget-share')).toContainText('56,5');
  await expect(amounts).toHaveText(pieAmounts);
  await chartControls.getByRole('button', { name: planning.pie }).click();
  await expect(pie).toBeVisible();
  await expect(page.getByRole('heading', { name: planning.incomeBreakdown })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: planning.chargeBreakdown })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: planning.duePayments })).toHaveCount(0);
  const expensePanel = page.getByRole('region', { name: planning.recordedExpensesForMonth });
  const expenseSummary = expensePanel.locator('summary');
  await expect(expenseSummary.locator('span')).toHaveText(
    'Gastos de alimentación, combustible y otros',
  );
  await expect(expenseSummary).toContainText('40,00');
  await expect(expensePanel.getByText('Groceries')).toBeHidden();
  await expenseSummary.press('Enter');
  await expect(expensePanel.getByText('Groceries')).toBeVisible();
  const groceries = expensePanel.locator('dl > div').filter({ hasText: 'Groceries' });
  await expect(groceries.locator('time')).toHaveAttribute('datetime', context.today);
  await expect(groceries.locator('dd')).toContainText('25,00');
  const transferPanel = page.locator('section').filter({
    has: page.getByRole('heading', { name: planning.byAccount }),
  });
  const transfers = transferPanel.locator('.planned-amount-list li');
  const expectedTransfers = [
    ['Month account', finance.account, '1.100,00'],
    ['Month account / Bills', planning.spaceLabel, '50,00'],
    ['Month account / Insurance', planning.spaceLabel, '10,00'],
  ] as const;
  await expect(transfers).toHaveCount(expectedTransfers.length);
  for (const [index, [destination, badge, expected]] of expectedTransfers.entries()) {
    const row = transfers.nth(index);
    await expect(row.getByText(destination, { exact: true })).toBeVisible();
    await expect(row.getByText(badge, { exact: true })).toBeVisible();
    await expect(row.locator('strong')).toContainText(expected);
  }
  const bills = transfers.filter({ hasText: 'Month account / Bills' });
  const billsSummary = bills.locator('summary');
  await expect(bills.locator('dl')).toBeHidden();
  await billsSummary.focus();
  await billsSummary.press('Enter');
  await expect(bills.locator('dt span')).toHaveText(['Bills annual', 'Bills monthly']);
  await expect(bills.locator('dt small')).toHaveText([
    planning.buckets.provision,
    planning.buckets.cost,
  ]);
  await expect(bills.locator('dd')).toContainText(['20,00', '30,00']);
  await expect(transfers.first().locator('dl')).toBeHidden();
  await billsSummary.click();
  await expect(bills.locator('dl')).toBeHidden();
  const saved = await page.request.get(`${baseURL}/api/v1/monthly-plans?month=${context.month}`);
  expect(saved.status()).toBe(404);
  const revision = await page.request.post(`${baseURL}/api/v1/commitments/${cost.id}/revisions`, {
    headers,
    data: {
      expectedVersion: cost.version,
      input: { ...cost.revision.input, amount: { currency: 'EUR', minorUnits: '120000' } },
    },
  });
  expect(revision.status()).toBe(201);
  await page.reload();
  await expect(page.locator('.plan-hero-amount')).toContainText('700,00');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: testInfo.outputPath('monthly-overview.png'), fullPage: true });
});
