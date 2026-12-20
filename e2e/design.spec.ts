// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Projektowanie na mapie: plan budynku pod schematem, kabel z punktem załamania, okno portów po upuszczeniu serwera.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

const PLAN = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#eee"/><path d="M300 0V400" stroke="#333" stroke-width="8"/></svg>`;

test('mapa pod schematem, punkt załamania kabla i porty TE nowego serwera', async ({ page }) => {
  await page.goto('/?scenario=services');
  await expect(page.getByText('SW1', { exact: true })).toBeVisible();

  // mapa z pliku
  await page.getByRole('button', { name: 'Sieć' }).click();
  await expect(page.getByRole('menuitem', { name: 'Wczytaj mapę…' })).toBeVisible();
  await page.getByRole('button', { name: 'Sieć' }).click();
  await page.locator('input[type=file][accept="image/*"]').setInputFiles({ name: 'plan.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(PLAN) });
  await expect(page.getByText(/^Wczytano mapę/)).toBeVisible();
  await expect(page.locator('image[aria-label="Mapa pod schematem"]')).toHaveCount(1);

  // kabel: zaznaczenie, dwuklik dodaje punkt załamania z uchwytem
  const cable = page.locator('svg[aria-label="Schemat sieci"] polyline[stroke=transparent]').first();
  // pasek kliknięcia kabla jest przezroczysty – Playwright uznaje go za niewidoczny, więc klikamy myszą w jego środek
  await cable.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
  const box = (await cable.boundingBox())!;
  const mid = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.click(mid.x, mid.y);
  await page.mouse.dblclick(mid.x, mid.y);
  await expect(page.getByText(/^Dodano punkt załamania/)).toBeVisible();
  await expect(page.locator('svg[aria-label="Schemat sieci"] circle title', { hasText: 'Punkt załamania' })).toHaveCount(1);

  // serwer przeciągnięty na schemat: najpierw okno z rodzajem i liczbą interfejsów
  await page.getByRole('button', { name: /^Serwer/ }).dragTo(page.locator('svg[aria-label="Schemat sieci"]'), { targetPosition: { x: 300, y: 200 } });
  const dialog = page.getByRole('dialog', { name: 'Nowy serwer' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(/TenGigabitEthernet/).fill('2');
  await expect(dialog.getByText('Interfejsy: Gi0/0, Te0/0, Te0/1')).toBeVisible();
  await dialog.getByRole('button', { name: 'Dodaj' }).click();
  await expect(page.getByText(/^Dodano serwer SRV2/)).toBeVisible();
});
