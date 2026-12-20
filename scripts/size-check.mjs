// Budżet rozmiaru (gzip) plików ładowanych na starcie – tych, do których odwołuje się dist/index.html.
// Doładowywane części (np. Sentry, przyszłe lazy-load scenariusze) nie wliczają się.
// Przekroczenie kończy weryfikację błędem: albo optymalizuj (code-splitting), albo świadomie podnieś limit.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET = { js: 240 * 1024, css: 15 * 1024 };
const html = readFileSync('dist/index.html', 'utf8');
const files = [...html.matchAll(/(?:src|href)="[^"]*?(assets\/[^"]+\.(js|css))"/g)];
const total = { js: 0, css: 0 };
for (const [, file, ext] of files) total[ext] += gzipSync(readFileSync(join('dist', file))).length;
let bad = false;
for (const k of Object.keys(BUDGET)) {
  const ok = total[k] <= BUDGET[k];
  bad ||= !ok;
  console.log(`${ok ? 'OK     ' : 'ZA DUŻO'} ${k}: ${(total[k] / 1024).toFixed(1)} kB gzip (limit ${BUDGET[k] / 1024} kB)`);
}
process.exitCode = bad ? 1 : 0;
