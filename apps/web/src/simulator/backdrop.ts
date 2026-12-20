// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Mapa pod schematem: wczytanie obrazu (plan budynku, piętra) z pliku. Obraz jest zmniejszany i zapisywany
// razem z siecią jako adres data:, dlatego musi być mały – pamięć przeglądarki ma ograniczony rozmiar.
import type { Backdrop } from '@netsim/engine/model';

/** najdłuższy bok zapisanego obrazu w pikselach */
const MAX_SIDE = 1600;
/** największy rozmiar zapisanego obrazu (znaki adresu data:) */
const MAX_LEN = 900_000;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('nie udało się odczytać obrazu – wybierz plik PNG, JPG, WebP albo SVG'));
    };
    img.src = url;
  });
}

/** obraz z pliku jako mapa dopasowana do obszaru roboczego w×h (z zachowaniem proporcji) */
export async function readBackdrop(file: File, w: number, h: number): Promise<Backdrop> {
  if (!file.type.startsWith('image/')) throw new Error('to nie jest obraz – wybierz plik PNG, JPG, WebP albo SVG');
  const img = await loadImage(file);
  const iw = img.naturalWidth || 1200;
  const ih = img.naturalHeight || 800;
  const k = Math.min(1, MAX_SIDE / Math.max(iw, ih));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(iw * k));
  canvas.height = Math.max(1, Math.round(ih * k));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('przeglądarka nie pozwala przetworzyć obrazu');
  // białe tło: przezroczyste plany (PNG, SVG) nie zrobią się czarne po zapisie w JPEG
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  let src = '';
  for (const q of [0.82, 0.7, 0.55, 0.4]) {
    src = canvas.toDataURL('image/jpeg', q);
    if (src.length <= MAX_LEN) break;
  }
  if (src.length > MAX_LEN) throw new Error('obraz jest zbyt szczegółowy – zmniejsz go albo zapisz jako JPG');
  const s = Math.min(w / canvas.width, h / canvas.height);
  return { src, x: 0, y: 0, w: Math.round(canvas.width * s), h: Math.round(canvas.height * s), opacity: 0.5, shade: shadeOf(canvas) };
}

/** jasność obrazu na siatce najwyżej 32×32 (średnia z pola, 16 poziomów) */
function shadeOf(src: HTMLCanvasElement): Backdrop['shade'] {
  const k = 32 / Math.max(src.width, src.height);
  const cols = Math.max(1, Math.round(src.width * k));
  const rows = Math.max(1, Math.round(src.height * k));
  const c = document.createElement('canvas');
  c.width = cols;
  c.height = rows;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  // zmniejszenie obrazu uśrednia piksele w każdym polu siatki
  ctx.drawImage(src, 0, 0, cols, rows);
  const px = ctx.getImageData(0, 0, cols, rows).data;
  let data = '';
  for (let i = 0; i < cols * rows; i++) {
    const l = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
    data += Math.min(15, Math.round(l * 15)).toString(16);
  }
  return { cols, rows, data };
}

/**
 * Klasa koloru podpisu w punkcie (x, y) schematu: ciemny tekst na jasnym tle, jasny na ciemnym.
 * Tło to mapa (z jej kryciem) nałożona na obszar roboczy jasnego albo ciemnego motywu.
 * Bez mapy albo poza nią – null (zwykłe kolory motywu).
 */
export function inkAt(bd: Backdrop | undefined, x: number, y: number, dark: boolean): 'light' | 'dark' | null {
  if (!bd || x < bd.x || y < bd.y || x > bd.x + bd.w || y > bd.y + bd.h) return null;
  let map = 0.85; // mapa bez siatki jasności (starszy zapis) – zwykle jasny plan
  const sh = bd.shade;
  if (sh) {
    const col = Math.min(sh.cols - 1, Math.floor(((x - bd.x) / bd.w) * sh.cols));
    const row = Math.min(sh.rows - 1, Math.floor(((y - bd.y) / bd.h) * sh.rows));
    map = parseInt(sh.data[row * sh.cols + col], 16) / 15;
  }
  const canvas = dark ? 0.1 : 0.97;
  const seen = bd.opacity * map + (1 - bd.opacity) * canvas;
  return seen > 0.5 ? 'dark' : 'light';
}
