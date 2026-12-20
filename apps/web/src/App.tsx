// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
import Simulator, { type SimulatorProps } from './simulator/Simulator';

/** Parametry z adresu: ?scenario=dhcp&variant=start&tasks=1 – zamiennik właściwości komponentu z Docusaurusa. */
function propsFromUrl(search: string): SimulatorProps {
  const q = new URLSearchParams(search);
  const list = q.get('scenarios');
  return {
    scenario: q.get('scenario') ?? 'lan',
    scenarios: list ? list.split(',') : undefined,
    variant: q.get('variant') ?? undefined,
    lockScenario: q.has('lock'),
    showTasks: q.has('tasks'),
  };
}

export default function App() {
  return (
    <main style={{ height: '100%', padding: '0 12px', boxSizing: 'border-box' }}>
      <Simulator {...propsFromUrl(window.location.search)} fill />
    </main>
  );
}
