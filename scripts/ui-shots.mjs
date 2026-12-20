// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Zrzuty ekranu interfejsu do porównania „przed” i „po” zmianie wyglądu (skill ui-symulatora).
//   npm run ui:shots -- before      → .shots/before/*.png
//   npm run ui:shots -- after       → .shots/after/*.png
// Uruchamia serwer deweloperski Vite, otwiera scenariusz „Usługi” i fotografuje widoki
// w motywie jasnym i ciemnym, na szerokim i wąskim ekranie.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const label = process.argv[2] ?? 'now';
const out = fileURLToPath(new URL(`../.shots/${label}/`, import.meta.url));
mkdirSync(out, { recursive: true });

const server = await createServer({
  configFile: fileURLToPath(new URL('../apps/web/vite.config.ts', import.meta.url)),
  server: { port: 5199 },
  logLevel: 'error',
});
await server.listen();
const url = 'http://localhost:5199/?scenario=services&variant=adresy';

const SIZES = { szeroki: { width: 1440, height: 900 }, waski: { width: 390, height: 844 } };
const THEMES = ['light', 'dark'];
const ui = 'lab';
const PC_TABS = ['Narzędzia', 'Interfejsy', 'Adresy IP', 'Terminal'];

const browser = await chromium.launch();
let count = 0;
try {
  for (const theme of THEMES)
    for (const [sizeName, viewport] of Object.entries(SIZES)) {
      const ctx = await browser.newContext({ viewport, colorScheme: theme });
      await ctx.addInitScript((t) => localStorage.setItem('netsim:settings', JSON.stringify({ state: { theme: t }, version: 2 })), theme);
      const page = await ctx.newPage();
      const shot = async (name) => {
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${out}${ui}-${sizeName}-${theme}-${name}.png` });
        count++;
      };
      const step = async (name, fn) => {
        try {
          await fn();
          await shot(name);
        } catch (err) {
          console.warn(`pominięto ${ui}-${sizeName}-${theme}-${name}: ${String(err).split('\n')[0]}`);
        }
      };

      await page.goto(url);
      await page.locator('svg').first().waitFor();
      await shot('01-ekran');

      await step('02-pc1-otwarte', () => page.getByText('PC1', { exact: true }).first().dblclick());
      for (const [k, tab] of PC_TABS.entries())
        await step(`0${3 + k}-pc1-${tab.toLowerCase().replace(/\s+/g, '-')}`, async () => {
          await page.getByRole('tab', { name: tab, exact: true }).first().click();
          if (tab === 'Terminal') {
            const input = page.getByLabel('Polecenie').first();
            for (const line of ['ipconfig /all', 'ipconfig /renow']) {
              await input.fill(line);
              await input.press('Enter');
            }
          }
        });
      await step('07-srv1', async () => {
        await page.keyboard.press('Escape');
        await page.getByText('SRV1', { exact: true }).first().dblclick();
      });
      await step('08-ustawienia', async () => {
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Ustawienia' }).click();
      });
      await ctx.close();
    }
} finally {
  await browser.close();
  await server.close();
}
console.log(`zapisano ${count} zrzutów w .shots/${label}/`);
