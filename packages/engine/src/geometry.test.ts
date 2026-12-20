// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Geometria kabla z punktami załamania.
import { describe, expect, it } from 'vitest';
import { insertBend, linkPoints, nearestSegment, pathLength, pointAt, pointAtDist } from './geometry';

const A = { x: 0, y: 0 };
const B = { x: 100, y: 100 };
const L = [{ x: 100, y: 0 }]; // kabel w kształcie litery L: w prawo, potem w dół

describe('kabel jako linia łamana', () => {
  it('bez punktów załamania to odcinek', () => {
    expect(linkPoints(A, B)).toEqual([A, B]);
    expect(pathLength(linkPoints(A, { x: 30, y: 40 }))).toBe(50);
  });

  it('długość i punkt w połowie kabla w kształcie L', () => {
    const pts = linkPoints(A, B, L);
    expect(pathLength(pts)).toBe(200);
    expect(pointAt(pts, 0.5)).toMatchObject({ x: 100, y: 0 });
    expect(pointAt(pts, 0.75)).toMatchObject({ x: 100, y: 50, dx: 0, dy: 1 });
    expect(pointAt(pts, 0.25)).toMatchObject({ x: 50, y: 0, dx: 1, dy: 0 });
  });

  it('odległość od końca i przycinanie do końców', () => {
    const pts = linkPoints(A, B, L);
    expect(pointAtDist(pts, -30)).toMatchObject({ x: 100, y: 70 });
    expect(pointAtDist(pts, 500)).toMatchObject({ x: 100, y: 100 });
    expect(pointAt(pts, -1)).toMatchObject({ x: 0, y: 0 });
  });

  it('nowy punkt trafia w najbliższy odcinek', () => {
    const pts = linkPoints(A, B, L);
    expect(nearestSegment(pts, { x: 95, y: 60 }).index).toBe(1);
    expect(insertBend(A, B, L, { x: 40.4, y: 3 })).toEqual([{ x: 40, y: 3 }, ...L]);
    expect(insertBend(A, B, L, { x: 97, y: 60 })).toEqual([...L, { x: 97, y: 60 }]);
  });
});
