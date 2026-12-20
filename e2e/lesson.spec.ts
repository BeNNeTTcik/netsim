// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Scenariusz nauczyciela: formularz „Opis i zadania”, zapis sieci do pliku i ponowne otwarcie.
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test('Sieć: nauczyciel dodaje zadanie, zapisuje plik, a uczeń go otwiera', async ({ page }) => {
  await page.goto('/?scenario=lan');
  await expect(page.getByText('SW1', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Sieć' }).click();
  await page.getByRole('menuitem', { name: 'Opis i zadania…' }).click();
  const form = page.getByRole('form', { name: 'Opis i zadania scenariusza' });
  await form.getByLabel('Tytuł').fill('Ping w sieci LAN');
  await form.getByLabel('Opis (każdy wiersz to osobny akapit)').fill('Sprawdź łączność.');
  await form.getByRole('button', { name: '+ Dodaj zadanie' }).click();
  await form.getByLabel('Treść').fill('Wyślij ping z PC1 do PC2.');
  await form.getByLabel('Sprawdzenie').selectOption({ label: 'Ping działa' });
  await expect(form.getByText('uzupełnij pole „z urządzenia”')).toBeVisible();
  await form.getByLabel('z urządzenia').selectOption('PC1');
  await form.getByLabel('do adresu albo urządzenia').fill('192.168.1.11');
  await form.getByRole('button', { name: 'Zapisz', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Ping w sieci LAN' })).toBeVisible();
  await expect(page.getByText('Wyślij ping z PC1 do PC2.')).toBeVisible();

  await page.getByRole('button', { name: 'Sieć' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Zapisz do pliku…' }).click()]);
  expect(download.suggestedFilename()).toBe('ping-w-sieci-lan.json');
  const path = await download.path();
  const file = JSON.parse(await readFile(path, 'utf8'));
  expect(file.version).toBe(3);
  expect(file.scenario.tasks[0].check).toEqual({ type: 'ping', from: 'PC1', to: '192.168.1.11' });
  expect(file.net.lesson).toBeUndefined();

  await page.getByRole('button', { name: 'Sieć' }).click();
  await page.getByRole('menuitem', { name: 'Nowa pusta sieć' }).click();
  await expect(page.getByText('SW1', { exact: true })).toHaveCount(0);

  await page.locator('input[type=file][accept*=json]').setInputFiles(path);
  await expect(page.getByText(/^Wczytano scenariusz „Ping w sieci LAN”/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ping w sieci LAN' })).toBeVisible();
  await expect(page.getByText('SW1', { exact: true })).toBeVisible();
});
