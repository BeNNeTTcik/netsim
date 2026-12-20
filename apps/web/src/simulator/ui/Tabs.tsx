// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Atom zakładek – role ARIA, klawiatura (strzałki, Home, End), przewijanie do wybranej zakładki
// i wygaszona krawędź, gdy zakładki nie mieszczą się w wierszu (uczeń widzi, że jest ich więcej).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import styles from '../styles.module.css';
import { tabKeys } from './tabKeys';

const EDGE = 32;

export type TabItem<K extends string> = { id: K; label: ReactNode };

type Props<K extends string> = {
  items: readonly TabItem<K>[];
  value: K;
  onChange: (id: K) => void;
  /** nazwa listy dla czytnika ekranu */
  label: string;
  /** id panelu z treścią wybranej zakładki (role="tabpanel") */
  panelId?: string;
  /** klasa kontenera i klasa wybranej zakładki – wygląd zależy od miejsca (nawigacja okna, panel boczny) */
  className: string;
  onClass: string;
};

export function Tabs<K extends string>({ items, value, onChange, label, panelId, className, onClass }: Props<K>) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ start: false, end: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      const horizontal = el.scrollWidth > el.clientWidth + 1;
      setMore({
        start: horizontal && el.scrollLeft > 1,
        end: horizontal && el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
      });
    };
    check();
    el.addEventListener('scroll', check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', check);
      ro.disconnect();
    };
  }, [items.length]);

  // przewiń tylko wtedy, gdy wybrana zakładka wystaje poza listę (zapas = szerokość wygaszonej krawędzi)
  useEffect(() => {
    const el = ref.current;
    const tab = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!el || !tab) return;
    const c = el.getBoundingClientRect();
    const r = tab.getBoundingClientRect();
    if (r.left < c.left) el.scrollLeft -= c.left - r.left + EDGE;
    else if (r.right > c.right) el.scrollLeft += r.right - c.right + EDGE;
    if (r.top < c.top) el.scrollTop -= c.top - r.top;
    else if (r.bottom > c.bottom) el.scrollTop += r.bottom - c.bottom;
  }, [value]);

  const edge = `${more.start ? styles.tabsMoreStart : ''} ${more.end ? styles.tabsMoreEnd : ''}`;
  return (
    <div ref={ref} className={`${className} ${edge}`} role="tablist" aria-label={label} onKeyDown={tabKeys}>
      {items.map((t) => {
        const on = t.id === value;
        return (
          <button
            type="button"
            role="tab"
            key={t.id}
            aria-selected={on}
            aria-controls={on ? panelId : undefined}
            tabIndex={on ? 0 : -1}
            className={on ? onClass : ''}
            onClick={() => onChange(t.id)}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
