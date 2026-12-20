// Hook Claude Code (PostToolUse): po edycji pliku formatuje go Prettierem, żeby `format:check` w CI nie zgłaszał różnic.
// Dostaje opis wywołania narzędzia jako JSON na stdin; błędy ignoruje (formatowanie nie może blokować pracy).
import { execFileSync } from 'node:child_process';

let input = '';
process.stdin.on('data', (c) => (input += c));
process.stdin.on('end', () => {
  try {
    const file = JSON.parse(input).tool_input?.file_path;
    if (file && /\.(ts|tsx|js|mjs|json|css|html|ya?ml)$/.test(file)) {
      execFileSync('npx', ['prettier', '--write', '--ignore-unknown', file], { stdio: 'ignore', shell: process.platform === 'win32' });
    }
  } catch {
    /* ignoruj */
  }
});
