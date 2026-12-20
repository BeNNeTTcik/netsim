// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Opisy na schemacie: domyślny rozmiar czcionki napisu i etykiety obszaru.
import { describe, expect, it } from 'vitest';
import type { Network } from './model';
import { newNote } from './noteData';

describe('newNote', () => {
  it('obszar ma mniejszą etykietę niż napis, a rozmiar można podać', () => {
    const net: Network = { devices: [], links: [], nextId: 1 };
    expect(newNote(net, 'zone', 0, 0).size).toBe(14);
    expect(newNote(net, 'text', 0, 0).size).toBe(18);
    expect(newNote(net, 'zone', 0, 0, { size: 24 }).size).toBe(24);
  });
});
