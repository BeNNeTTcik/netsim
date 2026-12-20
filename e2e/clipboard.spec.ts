// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test('Schemat: Ctrl+A, Ctrl+C i Ctrl+V wklejają kopię z wyborem konfiguracji', async ({ page }) => {
  await page.goto('/?scenario=lan');
  await expect(page.getByText('SW1', { exact: true })).toBeVisible();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+C');
  await expect(page.getByText(/^Skopiowano: /)).toBeVisible();
  await page.keyboard.press('Control+V');

  const dialog = page.getByRole('dialog', { name: 'Wklej kopię' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('checkbox', { name: /Komputery/ }).uncheck();
  await dialog.getByRole('button', { name: 'Wklej' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText('SW2', { exact: true })).toBeVisible();
  await expect(page.getByText('PC4', { exact: true })).toBeVisible();
  // komputery bez konfiguracji – bez adresu; drukarka z konfiguracją – z tym samym adresem co oryginał
  await expect(page.getByText('brak adresu')).toHaveCount(3);
  await expect(page.getByText('192.168.1.50/24')).toHaveCount(2);
});

test('Schemat: Delete usuwa kliknięte urządzenie', async ({ page }) => {
  await page.goto('/?scenario=lan');
  const sw = page.getByText('SW1', { exact: true });
  await expect(sw).toBeVisible();
  await page.getByText('DRUK1', { exact: true }).click();
  await page.keyboard.press('Delete');
  await expect(page.getByText('DRUK1', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/^Usunięto: DRUK1/)).toBeVisible();
});
