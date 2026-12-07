import { randomUUID } from 'node:crypto';
import { accountThumbnail } from '../../api/test/fixtures/account-thumbnail';
import type { components } from '@personal-finance/api-client';
import { test, expect, skipWelcomeGuide } from './fixtures';
import auth from '../src/i18n/locales/es-ES/auth.json' with { type: 'json' };
import planning from '../src/i18n/locales/es-ES/planning.json' with { type: 'json' };
import data from '../src/i18n/locales/es-ES/data.json' with { type: 'json' };
import security from '../src/i18n/locales/es-ES/security.json' with { type: 'json' };

test('a user downloads a ZIP and confirms replacement of a private workspace', async ({
  page,
  baseURL,
}, testInfo) => {
  if (!baseURL) throw new Error('Missing base URL');
  const register = async () => {
    await page.goto('/register');
    await page.getByLabel(auth.name, { exact: true }).fill('JSON browser user');
    await page.getByLabel(auth.email, { exact: true }).fill(`${randomUUID()}@example.test`);
    await page.getByLabel(auth.password, { exact: true }).fill('A JSON browser password 42');
    await page.getByLabel(auth.confirmation, { exact: true }).fill('A JSON browser password 42');
    await page.getByRole('button', { name: auth.registerAction, exact: true }).click();
    await skipWelcomeGuide(page);
    await expect(page.getByRole('heading', { name: planning.emptyTitle })).toBeVisible();
  };
  await register();
  const session = (await (
    await page.request.get(`${baseURL}/api/v1/auth/session`)
  ).json()) as components['schemas']['CurrentSessionDto'];
  const headers = { origin: baseURL, 'x-csrf-token': session.csrfToken };
  const created = await page.request.post(`${baseURL}/api/v1/accounts`, {
    headers,
    data: {
      name: 'Imported account example',
      currency: 'EUR',
      institution: null,
      reference: null,
      image: accountThumbnail,
    },
  });
  expect(created.status()).toBe(201);
  await page.goto('/settings/data');
  const pendingDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: data.exportAction, exact: true }).click();
  const download = await pendingDownload;
  expect(download.suggestedFilename()).toBe('personal-finance.zip');
  const file = testInfo.outputPath('financial-data.zip');
  await download.saveAs(file);
  const clear = page.getByRole('button', { name: data.deleteAction, exact: true });
  const dialog = page.getByRole('dialog');
  await clear.click();
  await dialog.getByRole('button', { name: security.cancel, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto('/accounts');
  await expect(page.getByRole('heading', { name: 'Imported account example' })).toBeVisible();
  await page.goto('/settings/data');
  await clear.click();
  await dialog.getByRole('button', { name: data.deleteAction, exact: true }).click();
  await expect(page.getByText(data.deleteSuccess)).toBeVisible();
  const logout = await page.request.post(`${baseURL}/api/v1/auth/logout`, { headers, data: {} });
  expect(logout.status()).toBe(204);
  await register();
  const recipient = (await (
    await page.request.get(`${baseURL}/api/v1/auth/session`)
  ).json()) as components['schemas']['CurrentSessionDto'];
  const existing = await page.request.post(`${baseURL}/api/v1/accounts`, {
    headers: { origin: baseURL, 'x-csrf-token': recipient.csrfToken },
    data: { name: 'Previous account', currency: 'EUR', institution: null, reference: null },
  });
  expect(existing.status()).toBe(201);
  await page.goto('/settings/data');
  await page.getByLabel(data.file, { exact: true }).setInputFiles(file);
  await page.getByRole('button', { name: data.reviewAction, exact: true }).click();
  await page.getByRole('button', { name: data.importAction, exact: true }).click();
  await expect(dialog.getByText(data.replaceWarning)).toBeVisible();
  await dialog.getByRole('button', { name: security.cancel, exact: true }).click();
  const oldId = ((await existing.json()) as components['schemas']['AccountDto']).id;
  const afterCancel = await page.request.get(`${baseURL}/api/v1/accounts`);
  expect(afterCancel.status()).toBe(200);
  expect((await afterCancel.json()).items).toEqual([expect.objectContaining({ id: oldId })]);
  await page.getByRole('button', { name: data.importAction, exact: true }).click();
  await dialog.getByRole('button', { name: data.replaceAction, exact: true }).click();
  await expect(page.locator('.data-import-success')).toBeVisible();
  await page.goto('/accounts');
  await expect(page.getByRole('heading', { name: 'Previous account', exact: true })).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Imported account example', exact: true }),
  ).toBeVisible();
  await expect(page.locator('.account-card .record-image img')).toHaveAttribute(
    'src',
    `data:image/png;base64,${accountThumbnail}`,
  );
  await page.goto('/settings/security');
  const deleteAccount = page
    .getByRole('region', { name: security.identityTitle, exact: true })
    .getByRole('button', { name: security.deleteAction, exact: true });
  await deleteAccount.click();
  await dialog.getByRole('button', { name: security.cancel, exact: true }).click();
  await deleteAccount.click();
  await dialog.getByLabel(security.currentPassword).fill('An incorrect password');
  await dialog.getByRole('button', { name: security.deleteAction }).click();
  await expect(dialog.getByRole('alert')).toHaveText(security.incorrectPassword);
  await dialog.getByLabel(security.currentPassword).fill('A JSON browser password 42');
  await dialog.getByRole('button', { name: security.deleteAction }).click();
  await expect(page).toHaveURL('/login');
});
