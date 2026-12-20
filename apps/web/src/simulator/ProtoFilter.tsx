// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Menu „Protokoły” w pasku odtwarzania: filtr zdarzeń pogrupowany według zadania (PROTO_GROUPS).
// Jedno kliknięcie przełącza całą grupę, „Tylko” zostawia jedną grupę, a chip – pojedynczy protokół.
import { useEffect, useRef, useState } from 'react';
import { PROTO_COLORS, PROTO_GROUPS, PROTO_LABEL, PROTO_INFO, type Protocol } from '@netsim/engine/model';
import { UiIcon } from './icons';
import styles from './styles.module.css';
import { Button } from './ui/Button';

type Filters = Record<Protocol, boolean>;

interface Props {
  /** protokoły włączonych pakietów i te, które pojawiły się w zdarzeniach */
  protos: Protocol[];
  filters: Filters;
  onChange: (f: Filters) => void;
}

function GroupCheck({ on, some, label, onToggle }: { on: boolean; some: boolean; label: string; onToggle: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = some && !on;
  }, [on, some]);
  return (
    <label className={styles.pfGroupName}>
      <input ref={ref} type="checkbox" checked={on} onChange={onToggle} />
      {label}
    </label>
  );
}

export function ProtoFilter({ protos, filters, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const shown = protos.filter((p) => filters[p]).length;

  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', out);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const set = (list: Protocol[], v: boolean) => onChange({ ...filters, ...Object.fromEntries(list.map((p) => [p, v])) });
  // „tylko”: TCP i UDP zostają włączone, bo filtr jest warstwowy – bez nich zniknęłyby też usługi (HTTP, DNS…)
  const only = (list: Protocol[]) => {
    const keep = new Set<Protocol>([...list, 'TCP', 'UDP']);
    onChange(Object.fromEntries(Object.keys(filters).map((p) => [p, keep.has(p as Protocol)])) as Filters);
  };
  const groups = PROTO_GROUPS.map((g) => ({ ...g, protos: g.protos.filter((p) => protos.includes(p)) })).filter((g) => g.protos.length);

  return (
    <div className={styles.pf} ref={box}>
      <Button
        on={open}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Które protokoły widać na liście, schemacie i diagramie"
      >
        <UiIcon name="filter" />
        Protokoły{' '}
        <span className={styles.pfCount}>
          {shown}/{protos.length}
        </span>
      </Button>
      {open && (
        <div className={styles.pfPop} role="dialog" aria-label="Filtr protokołów">
          <div className={styles.pfHead}>
            <Button onClick={() => set(protos, true)}>Pokaż wszystkie</Button>
            <Button onClick={() => set(protos, false)}>Ukryj wszystkie</Button>
          </div>
          {groups.map((g) => {
            const on = g.protos.every((p) => filters[p]);
            const some = g.protos.some((p) => filters[p]);
            return (
              <div key={g.id} className={styles.pfGroup}>
                <div className={styles.pfGroupRow}>
                  <GroupCheck on={on} some={some} label={g.name} onToggle={() => set(g.protos, !on)} />
                  <button
                    type="button"
                    className={styles.pfOnly}
                    onClick={() => only(g.protos)}
                    title={`Pokaż tylko: ${g.name}${g.id === 'transport' ? '' : ' (TCP i UDP zostają włączone)'}`}
                  >
                    tylko
                  </button>
                </div>
                <div className={styles.pfChips}>
                  {g.protos.map((p) => (
                    <button
                      type="button"
                      key={p}
                      className={`${styles.pfChip} ${filters[p] ? '' : styles.pfChipOff}`}
                      style={{ ['--c' as string]: PROTO_COLORS[p] }}
                      aria-pressed={filters[p]}
                      title={PROTO_INFO[p].name}
                      onClick={() => set([p], !filters[p])}
                    >
                      {PROTO_LABEL[p]}
                    </button>
                  ))}
                </div>
                {g.id === 'transport' && <p className={styles.pfNote}>Ukrycie TCP albo UDP ukrywa też usługi, które przez nie przechodzą (np. HTTP, DNS).</p>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
