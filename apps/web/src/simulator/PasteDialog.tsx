// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Okno wklejania (Ctrl+V): dla każdego rodzaju urządzenia w kopii uczeń wybiera, czy zachować konfigurację.
import { useEffect, useRef, useState } from 'react';
import type { Clip, KeepConfig } from '@netsim/engine/clipboard';
import { clipTypes } from '@netsim/engine/clipboard';
import type { DeviceType } from '@netsim/engine/model';
import { DeviceIcon } from './icons';
import styles from './styles.module.css';
import { Button } from './ui/Button';

const PLURAL: Record<DeviceType, string> = {
  pc: 'Komputery',
  server: 'Serwery',
  router: 'Routery',
  switch: 'Przełączniki',
  printer: 'Drukarki',
};

/** co zostaje przy „zachowaj konfigurację” – dla ucznia, własnymi słowami */
const KEEPS: Record<DeviceType, string> = {
  pc: 'adres IP, brama, DNS, DHCP, plik hosts, konto poczty',
  server: 'adres IP, usługi, rekordy DNS, strony, pliki, konta',
  router: 'adresy interfejsów, trasy, RIP/OSPF, NAT, pule DHCP',
  switch: 'VLAN-y, przypisanie portów do VLAN, opisy i zabezpieczenia portów',
  printer: 'adres IP, brama, DHCP',
};

interface Props {
  clip: Clip;
  onPaste: (keep: KeepConfig) => void;
  onClose: () => void;
}

export function PasteDialog({ clip, onPaste, onClose }: Props) {
  const types = clipTypes(clip);
  const [keep, setKeep] = useState<KeepConfig>(() => Object.fromEntries(types.map((t) => [t.type, true])));
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button[type=submit]')?.focus();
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
        aria-labelledby="netsim-paste-title"
        onSubmit={(e) => {
          e.preventDefault();
          onPaste(keep);
        }}
      >
        <div className={styles.setHead}>
          <h2 id="netsim-paste-title">Wklej kopię</h2>
          <button type="button" className={styles.winBtn} onClick={onClose} aria-label="Zamknij okno" title="Zamknij (Esc)">
            ✕
          </button>
        </div>
        <fieldset className={styles.pasteList}>
          <legend>Zachowaj konfigurację</legend>
          {types.map(({ type, count }) => (
            <label key={type} className={styles.pasteRow}>
              <input type="checkbox" checked={!!keep[type]} onChange={(e) => setKeep((k) => ({ ...k, [type]: e.target.checked }))} />
              <DeviceIcon type={type} size={22} />
              <span>
                <b>
                  {PLURAL[type]} ({count})
                </b>
                <span className={styles.muted}>{keep[type] ? KEEPS[type] : 'ustawienia jak u nowego urządzenia, ten sam układ interfejsów'}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className={styles.setFoot}>
          <Button onClick={onClose}>Anuluj</Button>
          <Button type="submit" variant="primary">
            Wklej
          </Button>
        </div>
      </form>
    </div>
  );
}
