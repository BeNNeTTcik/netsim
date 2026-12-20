// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Dane i geometria opisów na obszarze roboczym (kolory, rozmiary, prostokąt napisu) – bez komponentów,
// żeby notes.tsx eksportował same komponenty (szybkie odświeżanie w Vite).
import type { Note, NoteColor } from '@netsim/engine/model';
import styles from './styles.module.css';

export const NOTE_COLORS: { id: NoteColor; label: string }[] = [
  { id: 'ink', label: 'Domyślny' },
  { id: 'blue', label: 'Niebieski' },
  { id: 'green', label: 'Zielony' },
  { id: 'amber', label: 'Pomarańczowy' },
  { id: 'red', label: 'Czerwony' },
  { id: 'violet', label: 'Fioletowy' },
];

export const TEXT_SIZES = [14, 18, 24, 32, 44];
/** rozmiary etykiety obszaru (14 – domyślny) */
export const ZONE_SIZES = [12, 14, 18, 24, 32];
export const LINE = 1.25;

export const colorClass = (c: NoteColor) => styles[`nc_${c}`] ?? '';

// ---------- pomiar tekstu ----------

let ctx: CanvasRenderingContext2D | null = null;
function measure(text: string, size: number, bold: boolean): number {
  try {
    if (!ctx) ctx = document.createElement('canvas').getContext('2d');
    if (ctx) {
      ctx.font = `${bold ? 700 : 500} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      return ctx.measureText(text).width;
    }
  } catch {
    /* brak canvasu */
  }
  return text.length * size * 0.56;
}

/** Prostokąt zajmowany przez opis (dla napisu – obliczony z treści). */
export function noteBox(n: Note): { x: number; y: number; w: number; h: number } {
  if (n.kind === 'zone') return { x: n.x, y: n.y, w: n.w, h: n.h };
  const lines = (n.text || ' ').split('\n');
  const w = Math.max(24, ...lines.map((l) => measure(l, n.size, n.bold))) + 8;
  return { x: n.x - 4, y: n.y - 2, w, h: lines.length * n.size * LINE + 4 };
}
