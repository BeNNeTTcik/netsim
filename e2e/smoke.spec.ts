import { expect, test } from '@playwright/test';

test('symulator ładuje się bez błędów w konsoli', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await expect(page.locator('svg').first()).toBeVisible();
  await expect(page.getByText('PC1').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('scenariusz z adresu URL', async ({ page }) => {
  await page.goto('/?scenario=dhcp');
  await expect(page.getByText(/DHCP/).first()).toBeVisible();
});
