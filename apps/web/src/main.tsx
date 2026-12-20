// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
import { StrictMode } from 'react';
import { loadScenario } from '@netsim/engine/scenarios';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './ErrorBoundary';
import { initMonitoring } from './monitoring';
import { syncTheme } from './store/settings';
import './theme.css';

void initMonitoring();
syncTheme();

// plik scenariusza z adresu (?scenario=…) wczytuje się przez import() przed pierwszym rysowaniem symulatora
const start = new URLSearchParams(window.location.search).get('scenario') ?? 'lan';
loadScenario(start)
  .catch((e: unknown) => console.error('[symulator] nie udało się wczytać scenariusza:', e))
  .finally(() =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    ),
  );
