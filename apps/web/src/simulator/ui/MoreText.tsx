// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Atom: dłuższe objaśnienie ukryte za „więcej”. Bez `lead` widać pierwsze zdanie tekstu, z `lead` – tylko ten napis.
import { useState } from 'react';
import styles from '../styles.module.css';

export function MoreText({ text, lead, className }: { text: string; lead?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const cut = text.search(/\.\s/);
  const first = lead ?? (cut < 0 ? text : text.slice(0, cut + 1));
  const rest = lead ? text : cut < 0 ? '' : text.slice(cut + 2);
  return (
    <p className={className}>
      {first}
      {open && rest && <> {rest}</>}
      {rest && (
        <>
          {' '}
          <button type="button" className={styles.moreBtn} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'mniej' : 'więcej'}
          </button>
        </>
      )}
    </p>
  );
}
