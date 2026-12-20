// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Okno dodawania routera albo przełącznika: rodzaj i liczba interfejsów przed wstawieniem na schemat.
// Przeciągnięcie kafelka na schemat wstawia urządzenie od razu, z układem domyślnym.
import { useEffect, useRef, useState } from 'react';
import { TYPE_LABEL, defaultLayout, layoutError, layoutNames, shortIfName, type DeviceType, type PortLayout } from '@netsim/engine/model';
import styles from './styles.module.css';
import { Button } from './ui/Button';
import { PortLayoutFields } from './ui/PortLayoutFields';

export function NewDevice({ type, onAdd, onClose }: { type: DeviceType; onAdd: (l: PortLayout) => void; onClose: () => void }) {
  const [l, setL] = useState<PortLayout>(() => defaultLayout(type));
  const ref = useRef<HTMLFormElement>(null);
  const err = layoutError(type, l);
  const names = layoutNames(type, l);

  useEffect(() => {
    ref.current?.querySelectorAll<HTMLInputElement>('input')[1]?.focus();
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  return (
    <div className={styles.setBackdrop} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        ref={ref}
        className={styles.setDialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="netsim-new-title"
        onSubmit={(e) => {
          e.preventDefault();
          if (!err) onAdd(l);
        }}
      >
        <div className={styles.setHead}>
          <h2 id="netsim-new-title">Nowy {TYPE_LABEL[type].toLowerCase()}</h2>
          <button type="button" className={styles.winBtn} onClick={onClose} aria-label="Zamknij okno" title="Zamknij (Esc)">
            ✕
          </button>
        </div>
        <div className={styles.shareForm}>
          <PortLayoutFields value={l} onChange={setL} />
          <p className={styles.muted} role="status">
            {err ??
              `Interfejsy: ${names.length > 6 ? `${names.slice(0, 3).map(shortIfName).join(', ')} … ${shortIfName(names[names.length - 1])}` : names.map(shortIfName).join(', ')}`}
          </p>
        </div>
        <div className={styles.setFoot}>
          <Button onClick={onClose}>Anuluj</Button>
          <Button type="submit" variant="primary" disabled={!!err}>
            Dodaj
          </Button>
        </div>
      </form>
    </div>
  );
}
