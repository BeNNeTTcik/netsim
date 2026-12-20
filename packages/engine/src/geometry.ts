// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Geometria schematu: kabel jako linia łamana (urządzenie → punkty załamania → urządzenie),
// położenie na kablu (animacja pakietów, etykiety portów) i miejsce na nowy punkt załamania.
// Kształt kabla nie wpływa na symulację – to tylko rysunek, np. trasa po korytach kablowych.

export interface Pt {
  x: number;
  y: number;
}

/** punkty kabla od końca a do końca b */
export function linkPoints(a: Pt, b: Pt, bends: Pt[] = []): Pt[] {
  return [{ x: a.x, y: a.y }, ...bends.map((p) => ({ x: p.x, y: p.y })), { x: b.x, y: b.y }];
}

/** długość linii łamanej */
export function pathLength(pts: Pt[]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return n;
}

/**
 * Punkt na linii łamanej w odległości `dist` od początku (ujemna – od końca) i kierunek odcinka
 * (wektor jednostkowy). Odległość poza linią przycina się do jej końców.
 */
export function pointAtDist(pts: Pt[], dist: number): Pt & { dx: number; dy: number } {
  const total = pathLength(pts);
  let d = dist < 0 ? Math.max(0, total + dist) : Math.min(total, dist);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1];
    const q = pts[i];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    if (d <= len || i === pts.length - 1) {
      const t = len ? Math.min(1, d / len) : 0;
      return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, dx: len ? (q.x - p.x) / len : 1, dy: len ? (q.y - p.y) / len : 0 };
    }
    d -= len;
  }
  return { x: pts[0].x, y: pts[0].y, dx: 1, dy: 0 };
}

/** punkt na linii łamanej w ułamku `t` (0 – początek, 1 – koniec) jej długości */
export function pointAt(pts: Pt[], t: number): Pt & { dx: number; dy: number } {
  return pointAtDist(pts, pathLength(pts) * Math.min(1, Math.max(0, t)));
}

/** indeks odcinka (0 – od pierwszego punktu) najbliższego punktowi `p` i odległość od niego */
export function nearestSegment(pts: Pt[], p: Pt): { index: number; dist: number } {
  let best = { index: 0, dist: Infinity };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const l2 = vx * vx + vy * vy;
    const t = l2 ? Math.min(1, Math.max(0, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2)) : 0;
    const dist = Math.hypot(a.x + vx * t - p.x, a.y + vy * t - p.y);
    if (dist < best.dist) best = { index: i - 1, dist };
  }
  return best;
}

/** nowe punkty załamania po wstawieniu punktu `p` w odcinek najbliższy temu punktowi */
export function insertBend(a: Pt, b: Pt, bends: Pt[], p: Pt): Pt[] {
  const { index } = nearestSegment(linkPoints(a, b, bends), p);
  const out = bends.map((x) => ({ ...x }));
  out.splice(index, 0, { x: Math.round(p.x), y: Math.round(p.y) });
  return out;
}

/** opis linii łamanej dla atrybutu SVG `points` */
export const svgPoints = (pts: Pt[]) => pts.map((p) => `${p.x},${p.y}`).join(' ');
