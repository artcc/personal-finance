import { test as base, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import guide from '../src/i18n/locales/es-ES/onboarding.json' with { type: 'json' };

export async function skipWelcomeGuide(page: Page) {
  const dialog = page.getByRole('dialog', { name: guide.welcomeTitle });
  await dialog.getByRole('button', { name: guide.skip }).click();
  await expect(dialog).toHaveCount(0);
}

export const test = base.extend<{ clientAddress: void }>({
  clientAddress: [
    async ({ context }, use, testInfo) => {
      // Each worker represents a distinct client behind the explicitly trusted CI proxy.
      // Production throttling and the API limiter tests keep their normal configuration.
      const address = `198.18.${Math.floor(testInfo.workerIndex / 250)}.${(testInfo.workerIndex % 250) + 1}`;
      await context.setExtraHTTPHeaders({ 'X-Forwarded-For': address });
      await use();
    },
    { auto: true },
  ],
});
export { expect };
