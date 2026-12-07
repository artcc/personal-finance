import { expect, skipWelcomeGuide, test } from './fixtures';
import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import project from '../../../package.json' with { type: 'json' };
import common from '../src/i18n/locales/es-ES/common.json' with { type: 'json' };
import auth from '../src/i18n/locales/es-ES/auth.json' with { type: 'json' };
import shell from '../src/i18n/locales/es-ES/shell.json' with { type: 'json' };
import planning from '../src/i18n/locales/es-ES/planning.json' with { type: 'json' };
import guide from '../src/i18n/locales/es-ES/onboarding.json' with { type: 'json' };
import accounts from '../src/i18n/locales/es-ES/accounts.json' with { type: 'json' };
import security from '../src/i18n/locales/es-ES/security.json' with { type: 'json' };
import integrations from '../src/i18n/locales/es-ES/integrations.json' with { type: 'json' };
import finance from '../src/i18n/locales/es-ES/finance.json' with { type: 'json' };
import expenses from '../src/i18n/locales/es-ES/expenses.json' with { type: 'json' };
import sources from '../src/i18n/locales/es-ES/sources.json' with { type: 'json' };

const password = 'A browser example password 42';

test('access follows system appearance without reloading on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/login');
  const field = page.getByLabel(auth.email, { exact: true });
  await field.fill('reader@example.test');
  const lightSurface = await field.evaluate((input) => getComputedStyle(input).backgroundColor);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(field).toHaveCSS('color-scheme', 'dark');
  await expect(field).not.toHaveCSS('background-color', lightSurface);
  await expect(field).toHaveValue('reader@example.test');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(field).toHaveCSS('background-color', lightSurface);
});

test('links to operator recovery when SMTP is disabled', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: auth.recoveryTitle, exact: true }).click();
  await expect(page.getByRole('heading', { name: auth.recoveryTitle })).toBeVisible();
  await expect(page.getByText(auth.recoveryHelp)).toBeVisible();
  await expect(page.getByRole('button', { name: auth.requestAction })).toHaveCount(0);
  await page.getByRole('link', { name: auth.backToLogin, exact: true }).click();
  await expect(page).toHaveURL('/login');
});

test('submits the token only with a confirmed new password', async ({ page }) => {
  const token = 'a'.repeat(43);
  await page.route('**/api/v1/auth/recovery', (route) =>
    route.fulfill({ json: { enabled: true } }),
  );
  const submissions: unknown[] = [];
  await page.route('**/api/v1/auth/reset-password', (route) => {
    submissions.push(route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.goto(`/reset-password#${token}`);
  await expect(page).toHaveURL('/reset-password');
  await page.getByLabel(auth.newPassword, { exact: true }).fill(password);
  await page.getByLabel(auth.confirmation, { exact: true }).fill('Another example password');
  await page.getByRole('button', { name: auth.resetAction }).click();
  await expect(page.getByRole('alert')).toHaveText(auth.validation.passwordMismatch);
  expect(submissions).toEqual([]);
  await page.getByLabel(auth.confirmation, { exact: true }).fill(password);
  await page.getByRole('button', { name: auth.resetAction }).click();
  await expect(page.getByText(auth.resetComplete)).toBeVisible();
  expect(submissions).toEqual([{ token, password }]);
});

async function registerUser(page: Page) {
  const email = `${randomUUID()}@example.test`;
  await page.goto('/register');
  await page.getByLabel(auth.name, { exact: true }).fill('Browser user');
  await page.getByLabel(auth.email, { exact: true }).fill(email);
  await page.getByLabel(auth.password, { exact: true }).fill(password);
  await page.getByLabel(auth.confirmation, { exact: true }).fill(password);
  await page.getByRole('button', { name: auth.registerAction, exact: true }).click();
  await expect(page).toHaveURL('/');
  await skipWelcomeGuide(page);
  await expect(page.getByRole('heading', { name: planning.emptyTitle })).toBeVisible();
  return email;
}

async function closeAllSessions(page: Page) {
  await page.getByRole('button', { name: security.logoutAll, exact: true }).click();
  const responsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/v1/auth/logout-all' &&
      response.request().method() === 'POST',
  );
  await page
    .getByRole('dialog')
    .getByRole('button', { name: security.confirmAction, exact: true })
    .click();
  const response = await responsePromise;
  expect(response.status(), 'The server must confirm logout before the UI redirects').toBe(204);
  const hasCookie = async () => {
    const cookies = await page.context().cookies();
    return cookies.some((cookie) => cookie.name === 'pf_session');
  };
  await expect.poll(hasCookie, { message: 'Session cookie must be removed' }).toBe(false);
  await expect(page).toHaveURL('/login');
}

test('session restoration stays neutral until the workspace can open', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(Intl, 'Segmenter'));
  await registerUser(page);
  await expect(page.locator('.profile-avatar svg')).toBeVisible();
  const sessionUrl = '**/api/v1/auth/session';
  const contextUrl = '**/api/v1/financial-context';
  const heading = page.getByRole('heading', { name: planning.title, exact: true });
  for (const path of ['/login', '/register', '/']) {
    const session = Promise.withResolvers<void>();
    await page.route(sessionUrl, async (route) => {
      await session.promise;
      await route.continue();
    });
    try {
      await page.goto(path);
      const loading = page.getByRole('status');
      await expect(loading).toHaveText(common.loading);
      await expect(page.locator('.access-layout, .authenticated-layout')).toHaveCount(0);
      const offset = await loading.evaluate((status) => {
        const bounds = status.getBoundingClientRect();
        return {
          x: Math.abs(bounds.left + bounds.width / 2 - window.innerWidth / 2),
          y: Math.abs(bounds.top + bounds.height / 2 - window.innerHeight / 2),
        };
      });
      expect(offset.x).toBeLessThanOrEqual(1);
      expect(offset.y).toBeLessThanOrEqual(1);
    } finally {
      session.resolve();
    }
    await expect(page.getByRole('heading', { name: planning.emptyTitle })).toBeVisible();
    await expect(page).toHaveURL('/');
    await page.unroute(sessionUrl);
  }

  const context = Promise.withResolvers<void>();
  const overview = Promise.withResolvers<void>();
  await page.route(contextUrl, async (route) => {
    await context.promise;
    await route.fulfill({ status: 503, body: '{}' });
  });
  await page.route('**/api/v1/monthly-plans/overview?*', async (route) => {
    await overview.promise;
    await route.continue();
  });
  try {
    await page.reload();
    const picker = page.locator('.planning-period button');
    await expect(heading).toBeVisible();
    await expect(picker).toBeDisabled();
    await expect(page.getByRole('status')).toHaveText(common.loading);
    const indicator = page.locator('.loading-indicator');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(indicator).toHaveCSS('animation-name', 'loading-spin');
    await expect(indicator).toHaveCSS('animation-iteration-count', 'infinite');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(indicator).toBeVisible();
    await expect(indicator).toHaveCSS('animation-name', 'none');
    context.resolve();
    await expect(page.getByRole('alert')).toHaveText(common.connectionError);
    await expect(page.locator('.loading-indicator')).toHaveCount(0);
    await page.unroute(contextUrl);
    await page.getByRole('button', { name: common.retry }).click();
    await expect(picker).toBeEnabled();
    await expect(heading).toBeVisible();
    await expect(page.getByRole('status')).toHaveText(common.loading);
    await expect(page.locator('.loading-indicator')).toHaveCount(1);
  } finally {
    context.resolve();
    overview.resolve();
  }
  await expect(page.getByRole('heading', { name: planning.emptyTitle })).toBeVisible();
  await expect(page.locator('.loading-indicator')).toHaveCount(0);

  let contextRequests = 0;
  await page.route(contextUrl, (route) => {
    contextRequests++;
    return route.fulfill({ status: 503, body: '{}' });
  });
  await page.goto('/planning/2026-01');
  await expect(page.getByRole('heading', { name: planning.emptyTitle })).toBeVisible();
  expect(contextRequests).toBe(0);
});

test('browser-local preferences survive reload independently of the workspace currency', async ({
  page,
}) => {
  await registerUser(page);
  await page.goto('/settings/preferences');
  const sections = page.locator('section.settings-panel h2');
  await expect(sections).toHaveText(['Apariencia', 'Espacio financiero', 'Idioma y formato']);
  await page.locator('#language').selectOption('sv-SE');
  await expect(sections).toHaveText(['Ekonomisk arbetsyta', 'Språk och format', 'Utseende']);
  await page.locator('#language').selectOption('auto');
  const accountLinks = page.locator('.desktop-sidebar nav a[href^="/settings/"]');
  await expect(accountLinks).toHaveText([
    shell.data,
    integrations.title,
    shell.profile,
    'Preferencias',
    shell.security,
  ]);
  await page.locator('#language').selectOption('en-GB');
  await expect(accountLinks).toHaveText([
    'Data',
    'Integrations',
    'Preferences',
    'Profile',
    'Security',
  ]);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
  await expect(page.getByRole('heading', { level: 1, name: 'Preferences' })).toBeVisible();
  const theme = page.getByLabel('Theme', { exact: true });
  await expect(theme).toHaveValue('auto');
  await page.emulateMedia({ colorScheme: 'dark' });
  await theme.selectOption('light');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await theme.selectOption('dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await page.locator('#numbers').selectOption('es-ES');
  await expect(page.getByText('Example: 12.345,67')).toBeVisible();
  await page.locator('#dates').selectOption('ymd');
  await expect(page.getByText('Example: 2026-12-31')).toBeVisible();
  for (const currency of ['GBP', 'PLN', 'SEK', 'USD']) {
    const [currencyUpdate] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/v1/financial-context/currency') &&
          response.request().method() === 'PUT',
      ),
      page.locator('#currency').selectOption(currency),
    ]);
    expect(currencyUpdate.ok()).toBe(true);
    await expect(page.locator('#currency')).toHaveValue(currency);
    await expect(page.locator('#currency')).toBeEnabled();
  }
  await page.reload();
  await expect(page.locator('#language')).toHaveValue('en-GB');
  await expect(theme).toHaveValue('dark');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await theme.selectOption('auto');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await expect(page.locator('#numbers')).toHaveValue('es-ES');
  await expect(page.locator('#dates')).toHaveValue('ymd');
  await expect(page.locator('#currency')).toHaveValue('USD');
  await page.locator('#language').selectOption('auto');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-ES');
});

test('enables read-only agent access, shows the token once and revokes it', async ({ page }) => {
  await registerUser(page);
  await page.goto('/settings/integrations');
  await expect(page.getByLabel(integrations.allowWrites)).not.toBeChecked();
  await page.getByRole('button', { name: integrations.enable, exact: true }).click();
  await expect(page.getByLabel(integrations.secret)).toBeVisible();
  await expect(page.getByText(integrations.enabledRead)).toBeVisible();
  await page.reload();
  const serverUrl = new URL('/api/v1/mcp', page.url()).href;
  await expect(page.getByLabel(integrations.endpoint)).toHaveValue(serverUrl);
  await expect(page.getByLabel(integrations.secret)).toHaveCount(0);
  await expect(page.locator('.mcp-settings summary')).toHaveText([
    'Claude Code (Anthropic) · .mcp.json',
    'Codex (OpenAI) · config.toml',
    'OpenCode · opencode.jsonc',
  ]);
  const claudeExample = page.locator('details').filter({ hasText: 'Claude Code (Anthropic)' });
  await claudeExample.locator('summary').click();
  const config = await claudeExample.getByLabel(integrations.configuration).inputValue();
  expect(JSON.parse(config)).toEqual({
    mcpServers: {
      'personal-finance': {
        type: 'http',
        url: 'https://localhost_or_ip_server/api/v1/mcp',
        headers: { Authorization: 'Bearer ${PERSONAL_FINANCE_MCP_TOKEN}' },
      },
    },
  });
  await page.getByRole('button', { name: integrations.disable, exact: true }).click();
  await expect(page.getByText(integrations.disabled)).toBeVisible();
});

test('registration, session persistence, mobile navigation, and logout protect the workspace', async ({
  page,
  isMobile,
}, testInfo) => {
  await page.goto('/settings/security');
  await expect(page).toHaveURL('/login');
  await expect(page).toHaveTitle(common.documentTitle);
  await page.screenshot({ path: testInfo.outputPath('login.png'), fullPage: true });
  await registerUser(page);
  await page.locator('.profile-link').click();
  await expect(page.getByRole('heading', { name: shell.profile, exact: true })).toBeVisible();
  const nameInput = page.getByLabel(security.name, { exact: true });
  const saveProfile = page.getByRole('button', { name: finance.save, exact: true });
  await nameInput.fill(' Updated name ');
  await page.getByLabel(security.photo).setInputFiles({
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGOQaHD4DwADZAHY4hyFrAAAAABJRU5ErkJggg==',
      'base64',
    ),
  });
  await expect(page.getByRole('button', { name: finance.removeImage })).toBeVisible();
  await saveProfile.click();
  await expect(page.locator('.profile-link')).toHaveAccessibleName(
    shell.openProfile.replace('{{name}}', 'Updated name'),
  );
  await expect(nameInput).toHaveValue('Updated name');
  await expect(saveProfile).toBeDisabled();
  await page.reload();
  await expect(page.locator('.profile-avatar img')).toBeVisible();
  await expect(nameInput).toHaveValue('Updated name');
  const pendingName = '🧑‍💻 Pending name';
  await nameInput.fill(pendingName);
  const otherTab = await page.context().newPage();
  await otherTab.goto('/settings/profile');
  await otherTab.getByRole('button', { name: finance.removeImage }).click();
  await otherTab.getByRole('button', { name: finance.save, exact: true }).click();
  await expect(page.locator('.profile-avatar')).toHaveText('U');
  await expect(nameInput).toHaveValue(pendingName);
  const [profileRequest] = await Promise.all([
    page.waitForRequest(
      (request) =>
        request.method() === 'PATCH' && new URL(request.url()).pathname === '/api/v1/auth/profile',
    ),
    saveProfile.click(),
  ]);
  expect(profileRequest.postDataJSON()).toEqual({ displayName: pendingName });
  await expect(otherTab.locator('.profile-avatar')).toHaveText('🧑‍💻');
  await page.goto('/');
  const sessions = Promise.withResolvers<void>();
  const recovery = Promise.withResolvers<void>();
  await otherTab.route('**/api/v1/auth/sessions', async (route) => {
    await sessions.promise;
    await route.continue();
  });
  await otherTab.route('**/api/v1/auth/recovery', async (route) => {
    await recovery.promise;
    await route.continue();
  });
  try {
    await otherTab.goto('/settings/security');
    await expect(otherTab.getByRole('heading', { name: security.sessionsTitle })).toBeVisible();
    await expect(otherTab.locator('.loading-indicator')).toHaveCount(1);
    sessions.resolve();
    await expect(otherTab.getByRole('heading', { name: security.currentSession })).toBeVisible();
    await expect(otherTab.locator('.loading-indicator')).toHaveCount(1);
  } finally {
    sessions.resolve();
    recovery.resolve();
  }
  await expect(otherTab.locator('.loading-indicator')).toHaveCount(0);
  await page.bringToFront();
  await page.reload();
  await expect(page.getByRole('heading', { name: planning.emptyTitle })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-ES');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: testInfo.outputPath('workspace.png'), fullPage: true });
  const menu = page.locator(isMobile ? '.mobile-drawer' : '.desktop-sidebar');
  if (isMobile) {
    const openMenu = page.getByRole('button', { name: shell.openNavigation });
    const closeMenu = menu.getByRole('button', { name: shell.closeNavigation });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 });
    await openMenu.click();
    await expect(page.locator('body')).toHaveCSS('overflow-y', 'hidden');
    await closeMenu.click({ trial: true });
    const slidingOut = await closeMenu.evaluate((button: HTMLButtonElement) => {
      const dialog = button.closest('dialog')!;
      button.click();
      return (
        dialog.matches(':modal') &&
        dialog.getAnimations().some((animation) => {
          return animation instanceof CSSTransition && animation.transitionProperty === 'transform';
        })
      );
    });
    expect(slidingOut).toBe(true);
    await expect(menu).toBeHidden();
    await expect(page.locator('body')).not.toHaveCSS('overflow-y', 'hidden');
    await expect(openMenu).toBeFocused();
    await openMenu.click();
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: 1100, height: viewport.height });
    await expect(menu).toBeHidden();
    await expect(page.getByRole('main')).toBeFocused();
    await expect(page.locator('body')).not.toHaveCSS('overflow-y', 'hidden');
    await page.setViewportSize(viewport);
    await openMenu.click();
  }
  await expect(menu.getByRole('group', { name: shell.planSetup }).getByRole('link')).toHaveText([
    accounts.title,
    shell.expenses,
    shell.income,
    shell.commitments,
  ]);
  await expect(
    menu.getByRole('group', { name: shell.financialTracking }).getByRole('link'),
  ).toHaveText([shell.financing, shell.investments]);
  await expect(menu.getByRole('link', { name: planning.title })).toHaveAttribute(
    'aria-current',
    'location',
  );
  await expect(menu.getByRole('link', { name: planning.allocationTab, exact: true })).toHaveCount(
    0,
  );
  await expect(menu.getByText(shell.version.replace('{{version}}', project.version))).toBeVisible();
  await page.getByRole('link', { name: shell.security, exact: true }).click();
  await expect(page.getByRole('heading', { name: security.currentSession })).toBeVisible();
  await closeAllSessions(page);
  await expect(otherTab).toHaveURL('/login');
  await otherTab.close();
  await page.goto('/settings/security');
  await expect(page).toHaveURL('/login');
});

test('records spending in one month, retains its category and confirms deletion', async ({
  page,
}) => {
  await registerUser(page);
  const { today } = await (await page.request.get('/api/v1/financial-context')).json();
  await page.goto('/expenses');
  await page.locator('header').getByRole('button', { name: expenses.add }).click();
  await expect(page.getByRole('dialog').locator('input[type=date]')).toHaveValue(today);
  await page.getByRole('dialog').getByRole('button', { name: finance.cancel }).click();
  await page.goto('/expenses?month=2025-03');
  await expect(page.getByRole('heading', { name: expenses.empty })).toBeVisible();
  await page.locator('header').getByRole('button', { name: expenses.add }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(sources.name).fill('March petrol');
  const nameBox = await dialog.getByLabel(sources.name).boundingBox();
  expect(nameBox).not.toBeNull();
  expect(await dialog.getByLabel(sources.category).boundingBox()).toMatchObject({
    x: nameBox!.x,
    width: nameBox!.width,
  });
  await dialog.getByLabel(sources.category).selectOption('fuel');
  await dialog.getByLabel(expenses.spent).fill('80,15');
  await dialog.locator('input[type=date]').fill('2025-03-07');
  await dialog.getByRole('button', { name: finance.save }).click();
  const row = page.getByRole('article').filter({ hasText: 'March petrol' });
  await expect(row.getByText(expenses.categories.fuel)).toBeVisible();
  const breakdown = page.locator('.planning-panel').filter({
    has: page.getByRole('heading', { name: planning.budgetTitle }),
  });
  await page.goto('/planning/2025-03');
  await expect(breakdown.getByText(planning.recordedExpenses)).toBeVisible();
  await expect(page.locator('.plan-hero-amount')).toContainText('-80,15');
  await expect(
    page.getByRole('region', { name: planning.recordedExpensesForMonth }).locator('summary span'),
  ).toHaveText('Gastos de combustible');
  await page.goto('/planning/2025-04');
  await expect(breakdown.getByRole('heading', { name: planning.budgetTitle })).toBeVisible();
  await expect(breakdown.getByText(planning.recordedExpenses)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: planning.recordedExpensesForMonth })).toHaveCount(
    0,
  );
  await page.goto('/expenses?month=2025-04');
  await expect(page.getByRole('heading', { name: expenses.empty })).toBeVisible();
  await page.goto('/expenses?month=2025-03');
  await row.getByRole('button').click();
  await page.getByRole('menuitem', { name: finance.edit }).click();
  await dialog.getByLabel(expenses.spent).fill('85');
  await expect(dialog.locator('input[type=date]')).toHaveValue('2025-03-07');
  await dialog.locator('input[type=date]').fill('2025-03-08');
  await dialog.getByRole('button', { name: finance.save }).click();
  await expect(row.getByText(/85,00/)).toBeVisible();
  await row.getByRole('button').click();
  await page.getByRole('menuitem', { name: finance.edit }).click();
  await expect(dialog.locator('input[type=date]')).toHaveValue('2025-03-08');
  await dialog.getByRole('button', { name: finance.cancel }).click();
  await row.getByRole('button').click();
  await page.getByRole('menuitem', { name: finance.delete }).click();
  await expect(dialog).toHaveAccessibleName(/March petrol.*marzo/i);
  await dialog.getByRole('button', { name: finance.delete }).click();
  await expect(page.getByRole('heading', { name: expenses.empty })).toBeVisible();
});

test('login rejects invalid credentials and session loading recovers from a network error', async ({
  page,
  isMobile,
}) => {
  const email = await registerUser(page);
  await page.goto('/settings/security');
  await closeAllSessions(page);
  await page.getByLabel(auth.email, { exact: true }).fill(email);
  await page.getByLabel(auth.password, { exact: true }).fill('An incorrect browser password');
  await page.getByRole('button', { name: auth.loginAction, exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(auth.errors.invalidCredentials);
  await page.getByLabel(auth.password, { exact: true }).fill(password);
  await page.getByRole('button', { name: auth.loginAction, exact: true }).click();
  await expect(page).toHaveURL('/');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAccessibleName(guide.welcomeTitle);
  await dialog.getByRole('button', { name: guide.start }).click();
  await expect(dialog.getByRole('heading', { name: guide.overviewTitle })).toBeFocused();
  const bounds = await dialog.boundingBox();
  expect(bounds!.width).toBeLessThanOrEqual(725);
  expect(bounds!.height).toBeLessThanOrEqual(525);
  if (!isMobile) {
    const content = dialog.locator('.guide-content');
    expect(await content.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
  }
  await dialog.getByRole('button', { name: finance.previous }).click();
  await expect(dialog).toHaveAccessibleName(guide.welcomeTitle);
  await dialog.getByRole('button', { name: guide.start }).click();
  for (const title of [
    guide.setupTitle,
    guide.destinationsTitle,
    guide.trackingTitle,
    guide.agentAccessTitle,
    guide.farewellTitle,
  ]) {
    await dialog.getByRole('button', { name: finance.next }).click();
    await expect(dialog.getByRole('heading', { name: title })).toBeFocused();
  }
  await dialog.getByRole('button', { name: guide.finish }).click();
  await expect(page.getByRole('main')).toBeFocused();
  await page.reload();
  await expect(page.getByRole('heading', { name: planning.emptyTitle })).toBeVisible();
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.evaluate(() => {
    const channel = new BroadcastChannel('personal-finance-auth');
    channel.postMessage('revalidate');
    channel.close();
  });
  await expect(page.getByRole('alert')).toHaveText(common.connectionError);
  await expect(page.getByRole('heading', { name: planning.emptyTitle })).toBeVisible();
  await page.goto('/login');
  await expect(page.getByRole('alert')).toHaveText(common.connectionError);
  await expect(page.locator('.access-layout, .authenticated-layout')).toHaveCount(0);
  await page.unroute('**/api/v1/auth/session');
  await page.getByRole('button', { name: common.retry, exact: true }).click();
  await expect(page.getByRole('heading', { name: planning.emptyTitle })).toBeVisible();
});

test('registration checks password confirmation without submitting an account', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel(auth.name, { exact: true }).fill('Browser user');
  await page.getByLabel(auth.email, { exact: true }).fill(`${randomUUID()}@example.test`);
  const passwordInput = page.getByLabel(auth.password, { exact: true });
  const confirmationInput = page.getByLabel(auth.confirmation, { exact: true });
  await passwordInput.fill(password);
  const toggle = page.locator('button[aria-controls="password"]');
  await expect(toggle).toHaveAccessibleName(auth.showPassword);
  await toggle.press('Enter');
  await expect(passwordInput).toHaveAttribute('type', 'text');
  await expect(confirmationInput).toHaveAttribute('type', 'password');
  await expect(toggle).toHaveAccessibleName(auth.hidePassword);
  await toggle.press('Space');
  await expect(passwordInput).toHaveAttribute('type', 'password');
  await expect(passwordInput).toHaveValue(password);
  await confirmationInput.fill('A different long password');
  await page.getByRole('button', { name: auth.registerAction, exact: true }).click();
  await expect(page.getByText(auth.validation.passwordMismatch)).toBeVisible();
  await expect(page).toHaveURL('/register');
});
