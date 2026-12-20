// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Zakładka „Pomoc” panelu bocznego: jak zacząć, kolory, protokoły i ściąga poleceń wszystkich terminali.
// Ładowana przez import() – ściąga potrzebuje modułu terminali (Okienka, Pingwinek, Słupki).
import { commandsFor } from '@netsim/engine/cli';
import { type DeviceType, PROTO_COLORS, PROTO_INFO, PROTO_LABEL, stdUrl } from '@netsim/engine/model';
import { type PackSet, protocolsFor } from '@netsim/engine/packs';
import { slupkiDocs } from '@netsim/engine/terminals';
import styles from './styles.module.css';

export function HelpPanel({ packs }: { packs: PackSet }) {
  type Fake = Parameters<typeof commandsFor>[0];
  const dedupe = (list: ReturnType<typeof commandsFor>) => {
    const seen = new Set<string>();
    return list.filter((c) => (seen.has(c.verb) ? false : (seen.add(c.verb), true)));
  };
  // Słupki: jeden wiersz na tryb – znak zachęty i polecenia, które w nim działają
  const slupki = (type: DeviceType) =>
    slupkiDocs(type, packs).map((m) => ({ verb: `${type === 'router' ? 'R1' : 'SW1'}${m.prompt}`, syntax: m.cmds.map((c) => c.syntax) }));
  const groups: { title: string; cmds: { verb: string; syntax: string[] }[] }[] = [
    { title: 'Komputer – Okienka', cmds: commandsFor({ type: 'pc', os: 'windows' } as Fake, packs) },
    { title: 'Komputer – Pingwinek', cmds: commandsFor({ type: 'pc', os: 'linux' } as Fake, packs) },
    { title: 'Serwer – Pingwinek', cmds: commandsFor({ type: 'server', os: 'linux' } as Fake, packs) },
    { title: 'Router – Słupki', cmds: slupki('router') },
    { title: 'Przełącznik – Słupki', cmds: slupki('switch') },
    { title: 'Drukarka – polecenia symulatora', cmds: dedupe(commandsFor({ type: 'printer', os: 'sim' } as Fake, packs)) },
  ];
  return (
    <div className={styles.help}>
      <h3>Jak zacząć</h3>
      <ol>
        <li>Wybierz scenariusz u góry albo „Pusty projekt”.</li>
        <li>
          Przeciągnij urządzenia na schemat i połącz je narzędziem <strong>Kabel</strong>.
        </li>
        <li>Kliknij urządzenie, aby otworzyć jego okno i terminal.</li>
        <li>
          W trybie <strong>Symulacja</strong> kliknij kopertę albo wiersz listy, aby zobaczyć ramkę.
        </li>
        <li>
          Menu <strong>Sieć</strong> zapisuje sieć do pliku – także z opisem i zadaniami nauczyciela.
        </li>
      </ol>
      <h3>Kolory</h3>
      <p>
        <span className={styles.dot + ' ' + styles.dotUp} /> łącze aktywne · <span className={styles.dot + ' ' + styles.dotWarn} /> brak łącza ·{' '}
        <span className={styles.dot + ' ' + styles.dotOff} /> interfejs wyłączony
      </p>
      <h3>Protokoły</h3>
      <p className={styles.muted}>Kliknij protokół, aby otworzyć jego normę (RFC) na stronie rfc-editor.org.</p>
      <p className={styles.chips}>
        {protocolsFor(packs).map((p) => {
          const ref = PROTO_INFO[p].refs.find((r) => stdUrl(r.id));
          const url = ref && stdUrl(ref.id);
          return url ? (
            <a
              key={p}
              className={`${styles.chip} ${styles.chipLink}`}
              style={{ background: PROTO_COLORS[p] }}
              href={url}
              target="_blank"
              rel="noreferrer"
              title={`${PROTO_INFO[p].name} – ${ref.id}: ${ref.title} (otwiera się w nowej karcie)`}
            >
              {PROTO_LABEL[p]} · {ref.id}
            </a>
          ) : (
            <span key={p} className={styles.chip} style={{ background: PROTO_COLORS[p] }} title={PROTO_INFO[p].name}>
              {PROTO_LABEL[p]}
            </span>
          );
        })}
      </p>
      <h3>Polecenia w terminalu (włączone pakiety)</h3>
      {groups.map((g) => (
        <details key={g.title}>
          <summary>{g.title}</summary>
          <table className={styles.fields}>
            <tbody>
              {g.cmds.map((c) => (
                <tr key={c.verb}>
                  <th>{c.verb}</th>
                  <td>
                    {c.syntax.map((x) => (
                      <div key={x}>
                        <code>{x}</code>
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ))}
      <p className={styles.muted}>
        Słowa kluczowe można skracać (np. <code>sh ip ro</code>, <code>conf t</code>). W terminalu: <code>help</code>, <code>help route</code>, a na routerze i
        przełączniku także <code>?</code> – polecenia bieżącego trybu.
      </p>
    </div>
  );
}
