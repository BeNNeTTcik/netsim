// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Link do scenariusza: nauczyciel buduje adres, uczeń otwiera go i od razu jest we właściwym ćwiczeniu.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test('Link do scenariusza: adres z wariantem, zadaniami i blokadą otwiera właściwe ćwiczenie', async ({ page }) => {
  await page.goto('/?scenario=lan');
  await page.getByRole('button', { name: 'Link do scenariusza' }).click();
  const dialog = page.getByRole('dialog', { name: 'Link do scenariusza' });
  await dialog.getByLabel('Scenariusz', { exact: true }).selectOption('routing');
  await dialog.getByLabel('Stan początkowy').selectOption('wylaczone');
  await dialog.getByLabel('Pokaż listę zadań ze sprawdzaniem').check();
  await dialog.getByLabel('Ukryj wybór scenariusza').check();
  const url = await dialog.getByLabel('Adres').inputValue();
  expect(url).toMatch(/\?scenario=routing&variant=wylaczone&tasks&lock$/);

  await page.goto(url);
  // wybór scenariusza ukryty, tytuł ćwiczenia widoczny, przycisk linku schowany przed uczniem
  await expect(page.getByRole('button', { name: /^Scenariusz:/ })).toHaveCount(0);
  await expect(page.getByText('Dwie sieci i router').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Link do scenariusza' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Stan początkowy: Interfejsy routera wyłączone/ })).toBeVisible();
});
