import { randomUUID } from 'node:crypto';
import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import auth from '../src/i18n/locales/es-ES/auth.json' with { type: 'json' };
import accounts from '../src/i18n/locales/es-ES/accounts.json' with { type: 'json' };
import finance from '../src/i18n/locales/es-ES/finance.json' with { type: 'json' };
import sources from '../src/i18n/locales/es-ES/sources.json' with { type: 'json' };
import planning from '../src/i18n/locales/es-ES/planning.json' with { type: 'json' };
import shell from '../src/i18n/locales/es-ES/shell.json' with { type: 'json' };

async function expectCenteredLogo(card: Locator) {
  const image = card.locator('.record-image img');
  await expect(image).toBeVisible();
  const offset = await card.evaluate((element) => {
    const logo = element.querySelector('.record-image img')!.getBoundingClientRect();
    const title = element.querySelector('h2')!;
    const description = title.nextElementSibling!.getBoundingClientRect();
    return (logo.top + logo.bottom - title.getBoundingClientRect().top - description.bottom) / 2;
  });
  expect(Math.abs(offset)).toBeLessThanOrEqual(1);
}

test('a user configures an account, salary, and annual commitment without a preview step', async ({
  page,
}, testInfo) => {
  await page.goto('/register');
  await page.getByLabel(auth.name, { exact: true }).fill('Configuration user');
  await page.getByLabel(auth.email, { exact: true }).fill(`${randomUUID()}@example.test`);
  await page.getByLabel(auth.password, { exact: true }).fill('A configuration password 42');
  await page.getByLabel(auth.confirmation, { exact: true }).fill('A configuration password 42');
  await page.getByRole('button', { name: auth.registerAction, exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.getByRole('dialog').press('Escape');
  await expect(page.getByRole('main')).toBeFocused();

  await page.goto('/accounts');
  await expect(page.getByRole('heading', { name: accounts.firstAccountTitle })).toBeVisible();
  await page.getByLabel(finance.search).fill('Missing account');
  await expect(page.getByRole('heading', { name: accounts.noAccountsFound })).toBeVisible();
  await page.goto('/accounts?month=2031-12');
  const picker = page.getByRole('dialog', { name: planning.changeMonth });
  await page.locator('#accounts-month').click();
  const months = [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ];
  await expect(picker.locator('.planning-month-grid button')).toHaveText(months);
  await picker.getByLabel(planning.year).fill('2032');
  await picker.getByRole('button', { name: 'enero', exact: true }).click();
  await expect(page).toHaveURL('/accounts?month=2032-01');
  await page.getByRole('button', { name: accounts.createAccount, exact: true }).first().click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel(accounts.name, { exact: true }).fill('Planning account');
  const imageField = dialog.getByLabel(accounts.image);
  const preview = dialog.locator('.record-image');
  await expect(preview.locator('svg')).toBeVisible();
  await imageField.setInputFiles({
    name: 'large.png',
    mimeType: 'image/png',
    buffer: Buffer.alloc(4 * 1024 * 1024 + 1),
  });
  await expect(dialog.getByRole('alert')).toHaveText(finance.imageTooLarge);
  await imageField.setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('notes'),
  });
  await expect(dialog.getByRole('alert')).toHaveText(finance.imageFormat);
  await imageField.setInputFiles({
    name: 'damaged.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not a PNG'),
  });
  await expect(dialog.getByRole('alert')).toHaveText(finance.invalidImage);
  const imageFile = {
    name: 'account.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGOQaHD4DwADZAHY4hyFrAAAAABJRU5ErkJggg==',
      'base64',
    ),
  };
  await imageField.setInputFiles(imageFile);
  await expect(preview.locator('img')).toBeVisible();
  await dialog.getByRole('button', { name: finance.removeImage }).click();
  await expect(preview.locator('svg')).toBeVisible();
  await imageField.setInputFiles(imageFile);
  await expect(preview.locator('img')).toBeVisible();
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Planning account', exact: true })).toBeVisible();
  await expectCenteredLogo(page.locator('.records--list .account-card'));
  const emptySpaces = page.getByRole('button', {
    name: accounts.spacesCount_other.replace('{{count}}', '0'),
  });
  await expect(emptySpaces).toHaveAttribute('aria-expanded', 'false');
  await emptySpaces.click();
  await page.getByRole('button', { name: accounts.createSpace }).click();
  await dialog.getByLabel(accounts.name, { exact: true }).fill('Savings space');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Savings space', { exact: true })).toBeVisible();
  const spaceToggle = page.getByRole('button', {
    name: accounts.spacesCount_one.replace('{{count}}', '1'),
  });
  await spaceToggle.click();
  await page.getByLabel(finance.display.order).selectOption('titleDesc');
  await expect(spaceToggle).toHaveAttribute('aria-expanded', 'false');
  await spaceToggle.click();
  await expect(page.getByRole('heading', { name: accounts.spacesTitle })).toBeVisible();
  await page.getByRole('button', { name: finance.display.cards, exact: true }).click();
  await expectCenteredLogo(page.locator('.records--cards .account-card'));
  await expect(
    page.getByRole('button', { name: finance.display.cards, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  const options = page.getByRole('button', {
    name: finance.optionsFor.replace('{{name}}', 'Planning account'),
    exact: true,
  });
  await options.click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveText(
    [finance.archive, finance.delete, finance.edit].sort(new Intl.Collator('es-ES').compare),
  );
  await menu.getByRole('menuitem').first().press('Escape');
  await expect(options).toBeFocused();
  await options.click();
  await menu.getByRole('menuitem', { name: finance.archive, exact: true }).click();
  await dialog.getByRole('button', { name: accounts.reviewArchive }).click();
  await expect(dialog.getByRole('button', { name: accounts.confirmArchive })).toBeEnabled();
  await dialog.locator('#archive-month').click();
  await picker.press('Escape');
  await expect(dialog.getByRole('button', { name: accounts.confirmArchive })).toBeEnabled();
  await dialog.locator('#archive-month').click();
  await picker.getByRole('button', { name: 'marzo', exact: true }).click();
  await expect(dialog.getByRole('button', { name: accounts.confirmArchive })).toHaveCount(0);
  await expect(dialog.locator('#archive-month')).toContainText('Marzo de 2032');
  await dialog.getByRole('button', { name: finance.cancel }).click();
  await expect(page).toHaveURL('/accounts?month=2032-01');

  await page.goto('/income');
  await expect(
    page.getByRole('button', { name: finance.display.cards, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: finance.display.list, exact: true }).click();
  await page.getByRole('button', { name: sources.createIncome, exact: true }).first().click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel(sources.name, { exact: true }).fill('Net salary fixture');
  await dialog.getByLabel(sources.incomeImage).setInputFiles(imageFile);
  await expect(dialog.locator('.record-image img')).toBeVisible();
  await dialog.getByLabel(sources.netSalary, { exact: true }).fill('1000,00');
  await dialog.getByLabel(sources.annualGrossSalary, { exact: true }).fill('40000');
  await dialog.getByLabel(sources.maximumBonusRate, { exact: true }).fill('10');
  await expect(dialog.getByLabel(sources.maximumBonus, { exact: true })).toHaveValue(/4\.000,00/);
  await expect(dialog.getByLabel(sources.maximumAnnualGross, { exact: true })).toHaveValue(
    /44\.000,00/,
  );
  await dialog
    .getByLabel(finance.account, { exact: true })
    .selectOption({ label: 'Planning account' });
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Net salary fixture', exact: true }),
  ).toBeVisible();

  const salary = page.getByRole('article').filter({ hasText: 'Net salary fixture' });
  const totals = page.getByRole('region', { name: finance.sectionTotals, exact: true });
  await expect(totals.getByRole('heading', { level: 3 })).toHaveText([planning.totalIncome]);
  await expect(totals.locator('strong')).toContainText('1.000,00');
  const salaryMaximums = salary.locator('.salary-maximum dd');
  await expect(salaryMaximums).toHaveText([/44\.000,00/, /4\.000,00.*10\s*%/]);
  await expectCenteredLogo(salary);
  await page.getByRole('button', { name: finance.display.cards, exact: true }).click();
  await expect(salaryMaximums).toHaveText([/44\.000,00/, /4\.000,00.*10\s*%/]);
  await expectCenteredLogo(salary);
  await page.goto('/commitments');
  await page.getByRole('button', { name: sources.annual, exact: true }).click();
  await page.getByRole('button', { name: sources.createCommitment, exact: true }).first().click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel(sources.name, { exact: true }).fill('Annual fixture');
  await expect(dialog.getByLabel(sources.frequency, { exact: true })).toHaveValue('annual');
  await dialog.getByLabel(sources.category, { exact: true }).selectOption('insurance');
  await dialog.getByLabel(sources.annualAmount, { exact: true }).fill('120,00');
  await dialog
    .getByLabel(finance.account, { exact: true })
    .selectOption({ label: 'Planning account' });
  await dialog.getByLabel(finance.space, { exact: true }).selectOption({ label: 'Savings space' });
  await dialog.getByRole('button', { name: sources.addInstallment, exact: true }).click();
  await expect(dialog.locator('#installment-month-0 option')).toHaveText(['—', ...months]);
  await dialog.locator('#installment-month-0').selectOption('11');
  await dialog.getByLabel(sources.day, { exact: true }).fill('20');
  await dialog.locator('#installment-amount-0').fill('120,00');
  await dialog.locator('#amount').fill('121,00');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(dialog.getByText(finance.errors.installmentTotal)).toBeVisible();
  await dialog.locator('#amount').fill('120,00');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Annual fixture', exact: true })).toBeVisible();
  const payment = page.getByRole('article').filter({ hasText: 'Annual fixture' });
  await expect(
    payment.getByText('Planning account / Savings space', { exact: true }),
  ).toBeVisible();
  await expect(payment.getByText(sources.categories.insurance, { exact: true })).toBeVisible();
  await expect(payment.locator('.source-card-value strong')).toContainText('120,00');
  await expect(payment.locator('.source-card-value span')).toContainText('10,00');
  await expect(totals).toContainText('120,00');
  await expect(totals).toContainText('10,00');
  await page.getByLabel(sources.category, { exact: true }).selectOption('other');
  await expect(page.getByRole('heading', { name: sources.noPaymentsFound })).toBeVisible();
  await page.getByLabel(sources.category, { exact: true }).selectOption('insurance');
  await expect(payment).toBeVisible();
  await page.getByRole('button', { name: sources.monthly, exact: true }).click();
  await expect(page.getByRole('heading', { name: sources.noPaymentsFound })).toBeVisible();
  const allPayments = page.getByRole('button', { name: sources.allPayments, exact: true });
  await allPayments.click();
  await expect(payment).toBeVisible();
  await page.getByRole('button', { name: sources.createCommitment, exact: true }).click();
  await expect(dialog.getByLabel(sources.frequency, { exact: true })).toHaveValue('monthly');
  await dialog.getByLabel(sources.name, { exact: true }).fill('Monthly fixture');
  await dialog.getByLabel(sources.category, { exact: true }).selectOption('utilities');
  await dialog.locator('#amount').fill('15,00');
  await dialog
    .getByLabel(finance.account, { exact: true })
    .selectOption({ label: 'Planning account' });
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const monthlyPayment = page.getByRole('heading', { name: 'Monthly fixture', exact: true });
  await page.reload();
  await expect(allPayments).toHaveAttribute('aria-pressed', 'true');
  await expect(monthlyPayment).toBeVisible();
  await expect(payment).toBeVisible();
  await expect(totals).toContainText('25,00');
  const breakdown = page
    .locator('details')
    .filter({ has: page.getByText(sources.categoryBreakdown, { exact: true }) });
  await expect(breakdown.getByRole('list')).toBeHidden();
  await breakdown.locator('summary').press('Enter');
  const categoryRows = breakdown.getByRole('listitem');
  await expect(categoryRows).toContainText([
    sources.categories.utilities,
    sources.categories.insurance,
  ]);
  const insurance = categoryRows.getByRole('button', {
    name: new RegExp(sources.categories.insurance),
  });
  await expect(insurance).toContainText(/40\s*%/);
  await insurance.press('Enter');
  await expect(page.getByLabel(sources.category, { exact: true })).toHaveValue('insurance');
  await expect(monthlyPayment).toHaveCount(0);
  await expect(payment).toBeVisible();
  await expect(totals).toContainText('10,00');
  await expect(insurance).toHaveAttribute('aria-pressed', 'true');
  await expect(insurance).toContainText(/40\s*%/);
  await breakdown.getByRole('button', { name: sources.showAllCategories }).click();
  await expect(monthlyPayment).toBeVisible();
  await page.getByRole('button', { name: sources.monthly, exact: true }).click();
  await expect(totals.locator('strong')).toHaveCount(1);
  await expect(totals).toContainText('15,00');
  await expect(categoryRows).toHaveCount(1);
  await expect(categoryRows.first()).toContainText(/100\s*%/);
  await page.getByRole('button', { name: sources.annual, exact: true }).click();
  await expect(payment).toBeVisible();
  await expect(monthlyPayment).toHaveCount(0);
  await expect(insurance).toContainText('120,00');
  await expect(insurance.locator('small')).toContainText('10,00');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({
    path: testInfo.outputPath('financial-configuration.png'),
    fullPage: true,
  });

  await page.goto('/planning/2031-12/allocation');
  await page.getByRole('button', { name: `Diciembre de 2031 · ${planning.changeMonth}` }).click();
  await picker.getByLabel(planning.year).fill('2032');
  await picker.getByRole('button', { name: 'febrero', exact: true }).click();
  await expect(page).toHaveURL('/planning/2032-02');
  await expect(
    page.getByRole('button', { name: `Febrero de 2032 · ${planning.changeMonth}` }),
  ).toBeVisible();
  await page
    .getByRole('main')
    .getByRole('link', { name: planning.setupIncome, exact: true })
    .click();
  await expect(page.locator('#source-month')).toContainText('Febrero de 2032');
  await page.locator('#income-recurrence-filter').selectOption('once');
  const createOneOff = sources.createOneOff.replace('{{month}}', 'febrero de 2032');
  await page.getByRole('button', { name: createOneOff }).first().click();
  dialog = page.getByRole('dialog');
  await expect(dialog.locator('#recurrence')).toHaveValue('once');
  await expect(dialog.locator('#effective-month')).toContainText('Febrero de 2032');
  await dialog.locator('#source-name').fill('Single February payment');
  await dialog.locator('#netSalary').fill('300,00');
  await dialog.locator('#destination-account').selectOption({ label: 'Planning account' });
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Single February payment' })).toBeVisible();
  await page.locator('#income-recurrence-filter').selectOption('monthly');
  await page.getByRole('button', { name: sources.createIncome, exact: true }).first().click();
  await dialog.locator('#source-name').fill('Tax refund');
  await dialog.locator('#netSalary').fill('900,00');
  await dialog.locator('#income-kind').selectOption('professional');
  await dialog.locator('#vatRate').fill('21');
  await dialog.locator('#income-kind').selectOption({ label: sources.kinds.other });
  await dialog.locator('#recurrence').selectOption('once');
  await expect(dialog.locator('#netSalary, #annualGrossSalary, #base, #vatRate')).toHaveCount(0);
  await dialog.getByLabel(sources.netAmount, { exact: true }).fill('125,37');
  await dialog.locator('#destination-account').selectOption({ label: 'Planning account' });
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(page.locator('#income-recurrence-filter')).toHaveValue('once');
  await expect(totals.locator('strong')).toContainText('425,37');
  await page.locator('.source-filters summary').click();
  await page.locator('#source-kind-filter').selectOption('other');
  await expect(totals.locator('strong')).toContainText('125,37');
  const refund = page.getByRole('article').filter({ hasText: 'Tax refund' });
  await expect(refund).toContainText(sources.kinds.other);
  await refund
    .getByRole('button', { name: finance.optionsFor.replace('{{name}}', 'Tax refund') })
    .click();
  await menu.getByRole('menuitem', { name: finance.edit, exact: true }).click();
  await expect(dialog.locator('#netAmount')).toHaveValue('125,37');
  await dialog.locator('#netAmount').fill('135,37');
  await dialog.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(totals.locator('strong')).toContainText('135,37');
  if (testInfo.project.name === 'mobile-chromium')
    await page.getByRole('button', { name: shell.openNavigation }).click();
  await page.getByRole('link', { name: planning.title, exact: true }).click();
  await expect(page).toHaveURL('/planning/2032-02');
  await page.locator('.profile-link').click();
  await expect(page).toHaveURL('/settings/profile?month=2032-02');
  if (testInfo.project.name === 'mobile-chromium')
    await page.getByRole('button', { name: shell.openNavigation }).click();
  await page.getByRole('link', { name: shell.security, exact: true }).click();
  await expect(page).toHaveURL('/settings/security?month=2032-02');
  if (testInfo.project.name === 'mobile-chromium')
    await page.getByRole('button', { name: shell.openNavigation }).click();
  await page.getByRole('link', { name: planning.title, exact: true }).click();
  await expect(page).toHaveURL('/planning/2032-02');
});
