// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Edytor plików w terminalu Pingwinka: sudo nano otwiera stronę, Ctrl+S zapisuje, cat pokazuje nową treść.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test('Pingwinek: sudo nano zmienia stronę serwera WWW', async ({ page }) => {
  await page.goto('/?scenario=services&variant=adresy');
  await page.getByText('SRV1', { exact: true }).click();
  await page.getByRole('tab', { name: 'Terminal' }).click();
  const cmd = page.getByRole('textbox', { name: 'Polecenie' });

  await cmd.fill('sudo nano /var/www/html/index.html');
  await cmd.press('Enter');
  const editor = page.getByRole('region', { name: 'Edytor pliku /var/www/html/index.html' });
  await expect(editor).toBeVisible();
  const area = editor.getByRole('textbox', { name: 'Treść pliku /var/www/html/index.html' });
  // Enter z terminala nie może dopisać pustego wiersza do otwartego pliku
  await expect(area).toHaveValue(/^Witaj na serwerze szkolnym!/);
  await expect(editor.getByText('niezapisane zmiany')).toHaveCount(0);

  await area.fill('<h1>Plan lekcji</h1>');
  await expect(editor.getByText('niezapisane zmiany')).toBeVisible();
  await area.press('Control+s');
  await expect(editor.getByText('zapisano: /var/www/html/index.html (1 wiersz)')).toBeVisible();
  await editor.getByRole('button', { name: 'Zamknij' }).click();
  await expect(editor).toBeHidden();

  await cmd.fill('cat /var/www/html/index.html');
  await cmd.press('Enter');
  await expect(page.getByText('<h1>Plan lekcji</h1>', { exact: true })).toBeVisible();
});

test('Pingwinek: nano bez sudo otwiera plik tylko do odczytu', async ({ page }) => {
  await page.goto('/?scenario=services&variant=adresy');
  await page.getByText('SRV1', { exact: true }).click();
  await page.getByRole('tab', { name: 'Terminal' }).click();
  const cmd = page.getByRole('textbox', { name: 'Polecenie' });
  await cmd.fill('nano /etc/hosts');
  await cmd.press('Enter');
  const editor = page.getByRole('region', { name: 'Edytor pliku /etc/hosts' });
  await expect(editor.getByText('tylko do odczytu', { exact: true })).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Zapisz' })).toHaveCount(0);
  await editor.getByRole('textbox').press('Escape');
  await expect(editor).toBeHidden();
});
