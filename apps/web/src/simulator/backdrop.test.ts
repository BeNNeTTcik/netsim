// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Kolor podpisów urządzeń na mapie: ciemny tekst na jasnym fragmencie mapy, jasny na ciemnym.
import { describe, expect, it } from 'vitest';
import type { Backdrop } from '@netsim/engine/model';
import { inkAt } from './backdrop';

// mapa 200×100: lewa połowa biała, prawa czarna
const map = (opacity: number, shade = true): Backdrop => ({
  src: 'data:image/jpeg;base64,AAAA',
  x: 0,
  y: 0,
  w: 200,
  h: 100,
  opacity,
  ...(shade ? { shade: { cols: 2, rows: 1, data: 'f0' } } : {}),
});

describe('kolor podpisu na mapie', () => {
  it('bez mapy i poza mapą – kolory motywu', () => {
    expect(inkAt(undefined, 10, 10, true)).toBeNull();
    expect(inkAt(map(1), 300, 50, true)).toBeNull();
  });

  it('pełne krycie: tekst przeciwny do jasności mapy, niezależnie od motywu', () => {
    for (const dark of [true, false]) {
      expect(inkAt(map(1), 50, 50, dark)).toBe('dark');
      expect(inkAt(map(1), 150, 50, dark)).toBe('light');
    }
  });

  it('słabe krycie: przeważa tło obszaru roboczego', () => {
    expect(inkAt(map(0.25), 50, 50, true)).toBe('light');
    expect(inkAt(map(0.25), 150, 50, false)).toBe('dark');
  });

  it('mapa bez siatki jasności (starszy zapis) – traktowana jak jasny plan', () => {
    expect(inkAt(map(1, false), 150, 50, true)).toBe('dark');
  });
});
