// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test('Ustawienia: motyw ciemny zostaje po odświeżeniu', async ({ page }) => {
  await page.goto('/?scenario=services&variant=adresy');
  await page.getByRole('button', { name: 'Ustawienia' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ustawienia' });
  await dialog.getByText('Ciemny', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Gotowe' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('Ustawienia: stary zapis z układem Konsola przechodzi na Laboratorium z tym samym motywem', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('netsim:settings', JSON.stringify({ state: { ui: 'console', theme: 'dark' }, version: 1 })));
  await page.goto('/?scenario=services&variant=adresy');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('navigation', { name: 'Urządzenia i narzędzia' })).toBeVisible();
});

test('Laboratorium: każde otwarte urządzenie ma kartę w panelu bocznym', async ({ page }) => {
  await page.goto('/?scenario=services&variant=adresy');
  await page.getByText('PC1', { exact: true }).first().dblclick();
  await page.getByText('PC2', { exact: true }).first().dblclick();
  const tabs = page.getByRole('tablist', { name: 'Panel boczny' });
  await expect(tabs.getByRole('tab', { name: /^PC2/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('region', { name: 'Urządzenie PC2' })).toBeVisible();

  // przełączenie karty bez klikania w schemat
  await tabs.getByRole('tab', { name: /^PC1/ }).click();
  await expect(page.getByRole('region', { name: 'Urządzenie PC1' })).toBeVisible();

  await tabs.getByRole('button', { name: 'Zamknij PC1' }).click();
  await expect(tabs.getByRole('tab', { name: /^PC1/ })).toHaveCount(0);
  await expect(tabs.getByRole('tab', { name: /^PC2/ })).toBeVisible();
});
