import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import type { components } from '@personal-finance/api-client';
import { test, expect, skipWelcomeGuide } from './fixtures';
import auth from '../src/i18n/locales/es-ES/auth.json' with { type: 'json' };
import finance from '../src/i18n/locales/es-ES/finance.json' with { type: 'json' };
import assets from '../src/i18n/locales/es-ES/assets.json' with { type: 'json' };
import planning from '../src/i18n/locales/es-ES/planning.json' with { type: 'json' };

async function registerWithAccount(page: Page, baseURL: string | undefined) {
  await page.goto('/register');
  await page.getByLabel(auth.name, { exact: true }).fill('Asset browser user');
  await page.getByLabel(auth.email, { exact: true }).fill(`${randomUUID()}@example.test`);
  await page.getByLabel(auth.password, { exact: true }).fill('An asset browser password 42');
  await page.getByLabel(auth.confirmation, { exact: true }).fill('An asset browser password 42');
  await page.getByRole('button', { name: auth.registerAction, exact: true }).click();
  await skipWelcomeGuide(page);
  await expect(page.getByRole('heading', { name: planning.emptyTitle })).toBeVisible();
  if (!baseURL) throw new Error('Missing base URL');
  const sessionResponse = await page.request.get(`${baseURL}/api/v1/auth/session`);
  const session = (await sessionResponse.json()) as components['schemas']['CurrentSessionDto'];
  const headers = { origin: baseURL, 'x-csrf-token': session.csrfToken };
  const account = await page.request.post(`${baseURL}/api/v1/accounts`, {
    headers,
    data: { name: 'Asset bank', currency: 'EUR', institution: null, reference: null },
  });
  expect(account.status()).toBe(201);
  return headers;
}

test('removing the only investment on the last page returns to the remaining portfolio', async ({
  page,
  baseURL,
}) => {
  const headers = await registerWithAccount(page, baseURL);
  for (let i = 1; i <= 26; i++) {
    const response = await page.request.post('/api/v1/investments', {
      headers,
      data: {
        name: `Fund ${String(i).padStart(2, '0')}`,
        kind: 'fund',
        mode: 'contributions',
        planning: null,
        platform: null,
        ticker: null,
        ...(i === 1 && { openingAmount: { currency: 'EUR', minorUnits: '12345' } }),
      },
    });
    expect(response.status()).toBe(201);
  }
  await page.goto('/investments');
  await page.getByRole('button', { name: finance.next, exact: true }).click();
  const totals = page.getByRole('region', { name: finance.sectionTotals, exact: true });
  await expect(totals).toContainText('123,45');
  await page
    .getByRole('button', { name: finance.optionsFor.replace('{{name}}', 'Fund 26') })
    .click();
  await page.getByRole('menuitem', { name: finance.delete, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: finance.delete, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Fund 01', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: finance.previous, exact: true })).toBeDisabled();
  await expect(totals).toContainText('123,45');
});

test('a user records a financing, debt, unit movements, and a manual valuation', async ({
  page,
  baseURL,
}, testInfo) => {
  await registerWithAccount(page, baseURL);
  await page.goto('/financing');
  await page.getByRole('button', { name: assets.createFinancing, exact: true }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel(assets.name, { exact: true }).fill('Loan fixture');
  await dialog.getByLabel(assets.originalPrincipal, { exact: true }).fill('1000,00');
  await dialog.getByLabel(assets.monthlyPayment, { exact: true }).fill('100,00');
  await dialog.getByLabel(finance.account, { exact: true }).selectOption({ label: 'Asset bank' });
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Loan fixture', exact: true })).toBeVisible();
  const financingOptions = page.getByRole('button', {
    name: finance.optionsFor.replace('{{name}}', 'Loan fixture'),
  });
  await financingOptions.click();
  await page.getByRole('menuitem', { name: assets.reportDebt, exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel(assets.debtAmount, { exact: true }).fill('950,00');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  const debtReport = page.locator('dl').filter({
    has: page.getByText(assets.reportedDebt, { exact: true }),
  });
  await expect(debtReport.getByRole('definition')).toContainText('950,00');
  await expect(page.getByRole('region', { name: finance.sectionTotals })).toContainText('950,00');
  await page.getByLabel(finance.includeArchived, { exact: true }).check();
  await page.getByRole('button', { name: finance.display.list, exact: true }).click();
  await expect(page.getByLabel(finance.includeArchived, { exact: true })).toBeChecked();
  await expect(page.locator('.records--list')).toContainText('950,00');
  await financingOptions.click();
  await page.getByRole('menuitem', { name: assets.editInstalment, exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: finance.cancel, exact: true }).click();

  await page.goto('/investments');
  const kinds = page.getByRole('group', { name: assets.kind, exact: true });
  await expect(kinds.getByRole('button', { name: assets.allInvestments })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    page.getByRole('button', { name: finance.display.list, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: assets.createInvestment, exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel(assets.name, { exact: true }).fill('Unit asset fixture');
  await dialog.getByLabel(assets.kind, { exact: true }).selectOption('crypto');
  await dialog.getByLabel(assets.recordingMode, { exact: true }).selectOption('units');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Unit asset fixture', exact: true }),
  ).toBeVisible();
  await expect(kinds.getByRole('button')).toHaveText([assets.kinds.crypto, assets.allInvestments]);
  await kinds.getByRole('button', { name: assets.kinds.crypto }).click();
  await page.getByRole('button', { name: finance.display.cards, exact: true }).click();
  await page.reload();
  await expect(kinds.getByRole('button', { name: assets.kinds.crypto })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.records--cards')).toContainText('Unit asset fixture');
  const options = page.getByRole('button', {
    name: finance.optionsFor.replace('{{name}}', 'Unit asset fixture'),
  });
  const valuationAction = page.getByRole('menuitem', { name: assets.reportValuation, exact: true });
  await options.click();
  await expect(valuationAction).toBeEnabled();
  await valuationAction.press('Escape');
  await page.getByRole('link', { name: assets.movements, exact: true }).click();
  await page.getByRole('button', { name: assets.addMovement, exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel(assets.purchaseDate, { exact: true }).fill('2020-03-04');
  await dialog.getByLabel(assets.movementUnits, { exact: true }).fill('2');
  await dialog.getByLabel(assets.amount, { exact: true }).fill('100,00');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(
    page.locator('.asset-summary-strip > span').filter({ hasText: assets.units }).locator('strong'),
  ).toHaveText('2');
  await page.getByRole('button', { name: assets.addMovement, exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel(assets.movementKind, { exact: true }).selectOption('sell');
  await dialog.getByLabel(assets.saleDate, { exact: true }).fill('2020-03-09');
  await dialog.getByLabel(assets.movementUnits, { exact: true }).fill('1');
  await dialog.getByLabel(assets.amount, { exact: true }).fill('80,00');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(
    page.locator('.asset-summary-strip > span').filter({ hasText: assets.units }).locator('strong'),
  ).toHaveText('1');
  await expect(
    page.locator('.asset-summary-strip > span').filter({ hasText: assets.averagePurchasePrice }),
  ).toContainText('50,00');
  const rows = page.getByRole('row');
  await expect(rows.filter({ hasText: assets.movementKinds.buy }).locator('time')).toHaveAttribute(
    'datetime',
    '2020-03-04',
  );
  await expect(rows.filter({ hasText: assets.movementKinds.sell }).locator('time')).toHaveAttribute(
    'datetime',
    '2020-03-09',
  );
  await options.click();
  await valuationAction.click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel(assets.valuationAmount, { exact: true }).fill('130,00');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: testInfo.outputPath('investment-movements.png'), fullPage: true });
});

test('a confirmed opening and a manual contribution stay separate from the monthly plan', async ({
  page,
  baseURL,
}) => {
  await registerWithAccount(page, baseURL);
  await page.goto('/investments');
  await page.getByRole('button', { name: assets.createInvestment, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(assets.name, { exact: true }).fill('Monthly savings');
  await dialog.getByLabel(assets.kind, { exact: true }).selectOption('crypto');
  await dialog.getByLabel(assets.planningChoice).selectOption('create');
  const monthly = dialog.getByLabel(assets.monthlyContribution, { exact: true });
  await monthly.fill('100,00');
  await dialog.getByLabel(assets.startsOn).fill('2020-01-01');
  await dialog.getByLabel(assets.endsOn).fill('2020-06-30');
  await dialog.getByLabel(finance.account, { exact: true }).selectOption({ label: 'Asset bank' });
  const opening = dialog.getByLabel(assets.openingAmount);
  const estimate = dialog.getByRole('button', { name: assets.useEstimate });
  await estimate.click();
  await expect(opening).toHaveValue('600,00');
  await monthly.fill('80,00');
  await expect(opening).toHaveValue('');
  await estimate.click();
  await expect(opening).toHaveValue('480,00');
  await opening.fill('500,00');
  await monthly.fill('100,00');
  await expect(opening).toHaveValue('500,00');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  const card = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: 'Monthly savings' }) });
  const recorded = card
    .locator('dl div')
    .filter({ has: page.getByText(assets.recordedIn, { exact: true }) })
    .locator('dd');
  await expect(recorded).toContainText('500,00');
  await card
    .getByRole('button', { name: finance.optionsFor.replace('{{name}}', 'Monthly savings') })
    .click();
  await expect(card.getByRole('menuitem', { name: assets.editContribution })).toBeEnabled();
  await card.getByRole('menuitem', { name: assets.addContribution }).click();
  await dialog.getByLabel(assets.amount, { exact: true }).fill('75,00');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(recorded).toContainText('575,00');
  await expect(page.getByRole('region', { name: finance.sectionTotals })).toContainText('575,00');
  await expect(card).toContainText('600,00');
});
