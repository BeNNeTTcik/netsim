// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Wspólne pomocnicze funkcje trybów systemu (Okienka, Pingwinek, Słupki): format wyniku, podpowiedzi, tokeny polecenia.

import type { CliActions, CliLine, CliResult } from './cli';
import { Device, Iface, Network, OsMode, findIfaceByName, ifaceStatus } from './model';

/** nazwa trybu systemu w tekstach dla ucznia */
export const OS_LABEL: Record<OsMode, string> = { sim: 'symulator', windows: 'Okienka', linux: 'Pingwinek' };
import type { PackSet } from './packs';

/** pierwszy wiersz każdej odpowiedzi trybu systemu */
export const BANNER: Record<OsStyle, string> = {
  windows: 'styl systemu Okienka [][]',
  linux: 'styl systemu Pingwinek (*)>',
  slupki: 'styl systemu Słupki |.|.|',
};

/** styl odpowiedzi terminala: Okienka i Pingwinek (komputer, serwer), Słupki (router, przełącznik) */
export type OsStyle = 'windows' | 'linux' | 'slupki';

export interface OsCtx {
  net: Network;
  d: Device;
  line: string;
  act: CliActions;
  packs: PackSet;
  /** wykonuje polecenie symulatora (bez ograniczeń trybu) */
  sim: (line: string) => CliResult;
  /** wykonuje polecenie tak, jakby wpisał je użytkownik (z ograniczeniami trybu) */
  user: (line: string) => CliResult;
}

// ---------- pomocnicze ----------

export const o = (text: string): CliLine => ({ text, kind: 'out' });
export const e = (text: string): CliLine => ({ text: `błąd: ${text}`, kind: 'err' });
/** wskazówka: po błędzie wypisywana jako „sugestia: …”, po udanym poleceniu – pod wynikiem, po pustym wierszu */
export const tip = (text: string): CliLine => ({ text, kind: 'tip' });
/** „sugestia: czy masz na myśli …” – gdy słowo jest podobne do znanego (literówka) */
export const didYouMean = (word: string, list: string[]): CliLine[] => {
  const s = nearest(word, list);
  return s && s.toLowerCase() !== word.toLowerCase() ? [tip(`czy masz na myśli „${s}”`)] : [];
};

/** podobne słowo, a jeśli go nie ma – podane wskazówki (np. lista dostępnych podpoleceń) */
export const suggest = (word: string, list: string[], fallback: CliLine[]): CliLine[] => {
  const d = didYouMean(word, list);
  return d.length ? d : fallback;
};

/**
 * Układ odpowiedzi trybu systemu:
 *   styl systemu …            (nagłówek)
 *                             (pusty wiersz)
 *   wynik albo „błąd: …”
 *   sugestia: …               (po błędzie) / wskazówki pod wynikiem, po pustym wierszu
 * Wiersz „pomoc: help <polecenie>” dopisuje runOsCommand – tylko ono zna polecenie.
 */
export function res(os: OsStyle, lines: CliLine[]): CliResult {
  const error = lines.some((l) => l.kind === 'err');
  const body = lines.filter((l) => l.kind !== 'tip');
  while (body.length && body[0].kind === 'out' && !body[0].text.trim()) body.shift();
  while (body.length && body[body.length - 1].kind === 'out' && !body[body.length - 1].text.trim()) body.pop();
  const tips = lines.filter((l) => l.kind === 'tip');
  const after = error ? tips.map((l) => tip(`sugestia: ${l.text}`)) : tips.length && body.length ? [o(''), ...tips] : tips;
  return { lines: [{ text: BANNER[os], kind: 'os' }, o(''), ...body, ...after], error };
}

/** wynik polecenia symulatora w stylu trybu systemu: wskazówki symulatora jako wskazówki trybu */
export function simLines(r: CliResult): CliLine[] {
  return r.lines.map((l) => (l.kind === 'hint' ? tip(l.text.replace(/^Wskazówka:\s*/, '')) : l));
}

export function plural(n: number, one: string, few: string, many: string) {
  if (n === 1) return one;
  const t = n % 100;
  return n % 10 >= 2 && n % 10 <= 4 && (t < 12 || t > 14) ? few : many;
}

/** szerokość kolumny etykiet „etykieta -----:” – wspólna dla wyników, żeby dwukropki stały w jednej linii */
export const LABEL_W = 31;

/** „etykieta -------: wartość” z dwukropkiem w jednej kolumnie */
export function dotted(rows: [string, string][], width?: number): string[] {
  const w = Math.max(LABEL_W, width ?? 0, ...rows.map((r) => r[0].length + 8));
  return rows.map(([label, value]) => `${label} ${'-'.repeat(w - label.length - 1)}: ${value}`.trimEnd());
}

export function cols(head: string[], rows: string[][]): string[] {
  const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)) + 2);
  const line = (r: string[]) =>
    r
      .map((c, i) => (c ?? '').padEnd(w[i]))
      .join('')
      .trimEnd();
  return [line(head), ...rows.map(line)];
}

export const unquote = (s: string) => s.replace(/^["']|["']$/g, '');
export const tokens = (line: string) => (line.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map(unquote);

export function ifaceArg(d: Device, name: string | undefined, os: 'windows' | 'linux'): Iface | CliLine[] {
  const names = d.ifaces.filter((i) => !i.tunnel).map((i) => i.name);
  if (!name) return [e('podaj nazwę karty sieciowej'), tip(`karty tego komputera: ${names.join(', ')}`)];
  const i = findIfaceByName(d, name);
  if (i) return i;
  return [e(`komputer nie ma karty o nazwie „${name}”`), tip(`karty tego komputera: ${names.join(', ')} (${os === 'windows' ? 'ipconfig' : 'ip link'})`)];
}

/** pierwsza karta: komputer i serwer mają jedną (GigabitEthernet0/0) */
export const mainIf = (d: Device) => d.ifaces[0];

export function mediaState(net: Network, d: Device, i: Iface): string {
  const st = ifaceStatus(net, d, i);
  return st === 'disabled' ? 'interfejs wyłączony' : st === 'no-link' ? 'brak łącza (kabel odłączony)' : '';
}

/** podpowiedź „czy chodziło o…” – odległość edycyjna ≤ 2 */
export function nearest(word: string, list: string[]): string | null {
  const dist = (a: string, b: string) => {
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  };
  let best: string | null = null;
  let bd = 3;
  for (const w of list) {
    const x = dist(word.toLowerCase(), w.toLowerCase());
    if (x < bd) {
      bd = x;
      best = w;
    }
  }
  return best;
}

export const NEED_ROOT = (cmd: string): CliLine[] => [
  e('to polecenie zmienia ustawienia systemu, a zwykły użytkownik może je tylko oglądać'),
  tip(`sudo ${cmd}`),
];

/** jak to zrobić na tym urządzeniu – podpowiedzi silnika w składni systemu urządzenia */
export function howTo(d: Device, what: 'dns' | 'gw6' | 'mail'): string {
  const os = d.os === 'windows' || d.os === 'linux' ? d.os : 'sim';
  const T: Record<typeof what, Record<typeof os, string>> = {
    dns: {
      windows: 'netsh interface ip set dns GigabitEthernet0/0 static <adres>',
      linux: 'echo "nameserver <adres>" | sudo tee /etc/resolv.conf',
      sim: 'dns set <adres>',
    },
    gw6: {
      windows:
        'netsh interface ipv6 set interface GigabitEthernet0/0 routerdiscovery=enabled albo netsh interface ipv6 add route ::/0 GigabitEthernet0/0 <brama>',
      linux: 'sudo sysctl -w net.ipv6.conf.GigabitEthernet0/0.autoconf=1 albo sudo ip -6 route add default via <brama>',
      sim: 'ipv6 autoconf albo route add default via <adres>',
    },
    mail: { windows: 'okno komputera → Poczta → konto', linux: 'okno komputera → Poczta → konto', sim: 'mail account <użytkownik@domena> pass <hasło>' },
  };
  return T[what][os];
}
