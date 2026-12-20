// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Grupy filtra zdarzeń: każdy protokół należy do dokładnie jednej grupy.
import { expect, it } from 'vitest';
import { PROTO_COLORS, PROTO_GROUPS, type Protocol } from './model';

it('każdy protokół jest w dokładnie jednej grupie', () => {
  const all = PROTO_GROUPS.flatMap((g) => g.protos);
  expect(new Set(all).size).toBe(all.length);
  expect([...all].sort()).toEqual((Object.keys(PROTO_COLORS) as Protocol[]).sort());
});
