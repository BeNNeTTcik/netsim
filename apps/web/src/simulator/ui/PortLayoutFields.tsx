// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Molekuła: liczba interfejsów każdego rodzaju (Ethernet, GigabitEthernet, TenGigabitEthernet).
// Używana w oknie urządzenia (zakładka Interfejsy) i w oknie dodawania routera albo przełącznika.
import { IFACE_KINDS, type PortLayout } from '@netsim/engine/model';
import styles from '../styles.module.css';

export function PortLayoutFields({ value, onChange }: { value: PortLayout; onChange: (l: PortLayout) => void }) {
  return (
    <div className={styles.portLayout}>
      {IFACE_KINDS.map((k) => (
        <label key={k.id} title={`${k.long} – ${k.speed}`}>
          <span>
            {k.long} <span className={styles.muted}>{k.speed}</span>
          </span>
          <input
            type="number"
            min={0}
            max={24}
            value={value[k.id]}
            size={3}
            onChange={(e) => onChange({ ...value, [k.id]: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
          />
        </label>
      ))}
    </div>
  );
}
