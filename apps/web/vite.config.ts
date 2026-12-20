import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const engine = fileURLToPath(new URL('../../packages/engine/src', import.meta.url));

// BASE_PATH ustawia workflow wdrożenia: „/” dla własnej domeny, „/<repo>/” dla adresu <konto>.github.io/<repo>/.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@netsim\/engine\/scenarios$/, replacement: `${engine}/scenarios/index.ts` },
      { find: /^@netsim\/engine\/(.*)$/, replacement: `${engine}/$1.ts` },
    ],
  },
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev'),
  },
  build: {
    outDir: fileURLToPath(new URL('../../dist', import.meta.url)),
    emptyOutDir: true,
    sourcemap: true,
    // rozmiar pilnuje scripts/size-check.mjs (budżet gzip), więc ostrzeżenie Vite jest zbędne
    chunkSizeWarningLimit: 1000,
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
