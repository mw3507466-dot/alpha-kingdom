import { test, expect } from '@playwright/test';

// Requires `npm run build && npm run preview` (or set BASE_URL). Backend-dependent flows need a configured Supabase project.
test('home page renders brand and switches language/direction', async ({ page }) => {
  await page.goto(process.env.BASE_URL ?? 'http://localhost:4173/');
  await expect(page.getByRole('heading', { name: 'Alpha Kingdom' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('button', { name: /English/ }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});
