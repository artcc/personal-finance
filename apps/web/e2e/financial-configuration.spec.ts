import { randomUUID } from 'node:crypto';
import { test, expect } from './fixtures';
import auth from '../src/i18n/locales/es-ES/auth.json' with { type: 'json' };
import accounts from '../src/i18n/locales/es-ES/accounts.json' with { type: 'json' };
import finance from '../src/i18n/locales/es-ES/finance.json' with { type: 'json' };
import sources from '../src/i18n/locales/es-ES/sources.json' with { type: 'json' };
import planning from '../src/i18n/locales/es-ES/planning.json' with { type: 'json' };
import shell from '../src/i18n/locales/es-ES/shell.json' with { type: 'json' };

test('a user configures an account, salary, and annual commitment with server previews', async ({
  page,
}, testInfo) => {
  await page.goto('/register');
  await page.getByLabel(auth.name, { exact: true }).fill('Configuration user');
  await page.getByLabel(auth.email, { exact: true }).fill(`${randomUUID()}@example.test`);
  await page.getByLabel(auth.password, { exact: true }).fill('A configuration password 42');
  await page.getByLabel(auth.confirmation, { exact: true }).fill('A configuration password 42');
  await page.getByRole('button', { name: auth.registerAction, exact: true }).click();
  await expect(page).toHaveURL('/');

  await page.goto('/accounts');
  await page.getByRole('button', { name: accounts.createAccount, exact: true }).first().click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel(accounts.name, { exact: true }).fill('Planning account');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Planning account', exact: true })).toBeVisible();

  await page.goto('/income');
  await page.getByRole('button', { name: sources.createIncome, exact: true }).first().click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel(sources.name, { exact: true }).fill('Net salary fixture');
  await dialog.getByLabel(sources.netSalary, { exact: true }).fill('1000,00');
  await dialog
    .getByLabel(finance.account, { exact: true })
    .selectOption({ label: 'Planning account' });
  await dialog.getByRole('button', { name: sources.calculate, exact: true }).click();
  await expect(dialog.locator('.preview-values')).toContainText('1.000,00');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Net salary fixture', exact: true }),
  ).toBeVisible();

  await page.goto('/commitments');
  await page.getByRole('button', { name: sources.createCommitment, exact: true }).first().click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel(sources.name, { exact: true }).fill('Annual fixture');
  await dialog.getByLabel(sources.frequency, { exact: true }).selectOption('annual');
  await dialog.locator('#amount').fill('120,00');
  await dialog
    .getByLabel(finance.account, { exact: true })
    .selectOption({ label: 'Planning account' });
  await dialog.getByRole('button', { name: sources.addInstallment, exact: true }).click();
  await dialog.locator('#installment-month-0').selectOption('11');
  await dialog.getByLabel(sources.day, { exact: true }).fill('20');
  await dialog.locator('#installment-amount-0').fill('120,00');
  await dialog.getByRole('button', { name: sources.calculate, exact: true }).click();
  await expect(dialog.locator('.preview-value')).toContainText('10,00');
  await expect(dialog.getByRole('button', { name: finance.save, exact: true })).toBeEnabled();
  await dialog.locator('#amount').fill('121,00');
  await expect(dialog.getByRole('button', { name: finance.save, exact: true })).toBeDisabled();
  await dialog.locator('#amount').fill('120,00');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Annual fixture', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({
    path: testInfo.outputPath('financial-configuration.png'),
    fullPage: true,
  });

  await page.goto('/planning/2031-12/allocation');
  await page.getByRole('button', { name: `Diciembre de 2031 · ${planning.changeMonth}` }).click();
  const picker = page.getByRole('dialog', { name: planning.changeMonth });
  await picker.getByLabel(planning.year).fill('2032');
  await picker.getByRole('button', { name: 'febrero', exact: true }).click();
  await expect(page).toHaveURL('/planning/2032-02/allocation');
  await expect(
    page.getByRole('button', { name: `Febrero de 2032 · ${planning.changeMonth}` }),
  ).toBeVisible();
  await page.getByRole('link', { name: planning.setupIncome, exact: true }).click();
  await expect(page.locator('#source-month')).toHaveValue('2032-02');
  await page.locator('#income-recurrence-filter').selectOption('once');
  const createOneOff = sources.createOneOff.replace('{{month}}', 'febrero de 2032');
  await page.getByRole('button', { name: createOneOff }).first().click();
  dialog = page.getByRole('dialog');
  await expect(dialog.locator('#recurrence')).toHaveValue('once');
  await expect(dialog.locator('#effective-month')).toHaveValue('2032-02');
  await dialog.locator('#source-name').fill('Single February payment');
  await dialog.locator('#netSalary').fill('300,00');
  await dialog.locator('#destination-account').selectOption({ label: 'Planning account' });
  await dialog.getByRole('button', { name: sources.calculate }).click();
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Single February payment' })).toBeVisible();
  if (testInfo.project.name === 'mobile-chromium')
    await page.getByRole('button', { name: shell.openNavigation }).click();
  await page.getByRole('link', { name: shell.overview, exact: true }).click();
  await expect(page).toHaveURL('/planning/2032-02');
});
