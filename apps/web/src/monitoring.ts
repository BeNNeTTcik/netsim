// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Monitorowanie produkcyjne: błędy (Sentry) i Core Web Vitals.
// Działa tylko z ustawionym VITE_SENTRY_DSN. Wtedy SDK jest doładowywane osobno (dynamic import), więc bez DSN
// nie zwiększa paczki. Lokalnie i w testach nic nie jest wysyłane.

type Sentry = typeof import('@sentry/react');
let sentry: Sentry | null = null;

export async function initMonitoring() {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn) return;
  const [S, vitals] = await Promise.all([import('@sentry/react'), import('web-vitals')]);
  S.init({
    dsn,
    release: `netsim@${__APP_VERSION__}`,
    environment: import.meta.env.VITE_SENTRY_ENV ?? import.meta.env.MODE,
    integrations: [S.browserTracingIntegration()],
    tracesSampleRate: 0.1,
  });
  sentry = S;
  const report = (m: { name: string; value: number }) => S.setMeasurement(m.name, m.value, m.name === 'CLS' ? '' : 'millisecond');
  vitals.onCLS(report);
  vitals.onINP(report);
  vitals.onLCP(report);
}

export function reportError(error: unknown, extra?: Record<string, unknown>) {
  if (sentry) sentry.captureException(error, { extra });
  else console.error(error);
}
