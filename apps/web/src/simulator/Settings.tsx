// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Okno „Ustawienia”: wybór motywu. Zmiana działa od razu, zapis w magazynie `settings`.
import { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { THEMES, useSettings } from '../store/settings';
import styles from './styles.module.css';
import { Button } from './ui/Button';

export function Settings({ onClose }: { onClose: () => void }) {
  const { theme, setTheme } = useSettings(useShallow((s) => ({ theme: s.theme, setTheme: s.setTheme })));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  return (
    <div className={styles.setBackdrop} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.setDialog} role="dialog" aria-modal="true" aria-labelledby="netsim-settings-title" ref={ref}>
        <div className={styles.setHead}>
          <h2 id="netsim-settings-title">Ustawienia</h2>
          <button type="button" className={styles.winBtn} onClick={onClose} aria-label="Zamknij ustawienia" title="Zamknij (Esc)">
            ✕
          </button>
        </div>
        <fieldset className={styles.setGroup}>
          <legend>Motyw</legend>
          <div className={styles.setSeg}>
            {THEMES.map((t) => (
              <label key={t.id} className={theme === t.id ? styles.setSegOn : ''}>
                <input type="radio" name="netsim-theme" value={t.id} checked={theme === t.id} onChange={() => setTheme(t.id)} />
                {t.name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className={styles.setFoot}>
          <Button variant="primary" onClick={onClose}>
            Gotowe
          </Button>
        </div>
      </div>
    </div>
  );
}
