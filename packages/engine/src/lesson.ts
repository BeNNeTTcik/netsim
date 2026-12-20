// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Scenariusz nauczyciela zapisany w pliku sieci: tytuł, opis i zadania z warunkami sprawdzenia.
// Warunki to dane (typ + pola), a nie kod – wczytanie pliku od innej osoby nie uruchamia żadnego programu.
import { clone, getIface, hasIp, maskToPrefix, normalizeNet, routingTable } from './model';
import type { Device, Network } from './model';
import type { PackSet } from './packs';
import { REPLY, icmpArrived } from './scenarios/checks';
import type { CheckCtx, Task } from './scenarios/types';

export type Level = 'podstawowy' | 'średni' | 'zaawansowany';
export const LEVELS: Level[] = ['podstawowy', 'średni', 'zaawansowany'];

export type CheckSpec =
  | { type: 'ping'; from: string; to: string }
  | { type: 'ip'; device: string; address: string }
  | { type: 'gateway'; device: string; address: string }
  | { type: 'route'; device: string; network: string }
  | { type: 'portVlan'; device: string; port: string; vlan: number }
  | { type: 'dhcp'; device: string }
  | { type: 'dns'; device: string; name: string };
export type CheckType = CheckSpec['type'];

export interface LessonTask {
  text: string;
  hint?: string;
  /** brak warunku – uczeń sam zaznacza zadanie (np. odpowiedź na pytanie) */
  check?: CheckSpec;
}

export interface Lesson {
  title: string;
  level: Level;
  /** każdy wiersz to osobny akapit */
  description: string;
  tasks: LessonTask[];
  /** stan początkowy sieci (przycisk „Reset”); nie trafia do pliku */
  start?: Network;
}

/** Rodzaj pola warunku – formularz dobiera do niego listę wyboru. */
export type FieldKind = 'device' | 'port' | 'address' | 'text' | 'number';

export interface CheckField {
  key: string;
  label: string;
  kind: FieldKind;
  placeholder?: string;
}

/** Opis warunków dla formularza nauczyciela (kolejność = kolejność na liście). */
export const CHECKS: Record<CheckType, { label: string; fields: CheckField[] }> = {
  ping: {
    label: 'Ping działa',
    fields: [
      { key: 'from', label: 'z urządzenia', kind: 'device' },
      { key: 'to', label: 'do adresu albo urządzenia', kind: 'address', placeholder: '192.168.1.10' },
    ],
  },
  ip: {
    label: 'Urządzenie ma adres',
    fields: [
      { key: 'device', label: 'urządzenie', kind: 'device' },
      { key: 'address', label: 'adres', kind: 'text', placeholder: '192.168.1.10/24' },
    ],
  },
  gateway: {
    label: 'Komputer ma bramę',
    fields: [
      { key: 'device', label: 'urządzenie', kind: 'device' },
      { key: 'address', label: 'brama', kind: 'text', placeholder: '192.168.1.1' },
    ],
  },
  route: {
    label: 'Router ma trasę',
    fields: [
      { key: 'device', label: 'urządzenie', kind: 'device' },
      { key: 'network', label: 'sieć', kind: 'text', placeholder: '192.168.2.0/24' },
    ],
  },
  portVlan: {
    label: 'Port w VLAN',
    fields: [
      { key: 'device', label: 'przełącznik', kind: 'device' },
      { key: 'port', label: 'port', kind: 'port' },
      { key: 'vlan', label: 'VLAN', kind: 'number', placeholder: '10' },
    ],
  },
  dhcp: {
    label: 'Adres z DHCP',
    fields: [{ key: 'device', label: 'urządzenie', kind: 'device' }],
  },
  dns: {
    label: 'Nazwa rozwiązana przez DNS',
    fields: [
      { key: 'device', label: 'urządzenie', kind: 'device' },
      { key: 'name', label: 'nazwa', kind: 'text', placeholder: 'www.szkola.pl' },
    ],
  },
};

/** Nowy warunek danego typu z pustymi polami. */
export function emptyCheck(type: CheckType): CheckSpec {
  const o: Record<string, unknown> = { type };
  for (const f of CHECKS[type].fields) o[f.key] = f.kind === 'number' ? 0 : '';
  return o as unknown as CheckSpec;
}

const devByName = (net: Network, name: string) => net.devices.find((d) => d.name.toLowerCase() === name.trim().toLowerCase());

/** „192.168.1.0/24” → sieć i prefiks; bez prefiksu – null w miejscu prefiksu */
function splitPrefix(s: string): { addr: string; prefix: number | null } {
  const [a, p] = s.trim().split('/');
  const n = p === undefined ? null : Number(p);
  return { addr: a.toLowerCase(), prefix: n !== null && Number.isInteger(n) ? n : null };
}

/** adresy urządzenia (IPv4 i IPv6, bez adresów lokalnych łącza) */
function addrsOf(d: Device): string[] {
  return d.ifaces.flatMap((i) => [...(hasIp(i) ? [i.ip] : []), ...i.ip6.filter((a) => a.origin !== 'link').map((a) => a.addr.toLowerCase())]);
}

/** Czy warunek jest spełniony w sieci (i w zdarzeniach do bieżącej chwili)? */
export function runCheck(spec: CheckSpec, c: CheckCtx): boolean {
  const d = 'device' in spec ? devByName(c.net, spec.device) : undefined;
  switch (spec.type) {
    case 'ping': {
      const from = devByName(c.net, spec.from);
      if (!from) return false;
      const target = devByName(c.net, spec.to);
      const ips = target ? addrsOf(target) : [spec.to.trim().toLowerCase()];
      return ips.some((ip) => icmpArrived(c, from.name, ip, REPLY));
    }
    case 'ip': {
      if (!d) return false;
      const want = splitPrefix(spec.address);
      return d.ifaces.some(
        (i) =>
          (hasIp(i) && i.ip === want.addr && (want.prefix === null || maskToPrefix(i.mask) === want.prefix)) ||
          i.ip6.some((a) => a.addr.toLowerCase() === want.addr && (want.prefix === null || a.prefix === want.prefix)),
      );
    }
    case 'gateway': {
      const a = spec.address.trim().toLowerCase();
      return !!d && (d.gateway === a || d.gateway6.toLowerCase() === a);
    }
    case 'route': {
      if (!d) return false;
      const want = splitPrefix(spec.network);
      return routingTable(c.net, d).some((r) => r.active && r.network.toLowerCase() === want.addr && (want.prefix === null || r.prefix === want.prefix));
    }
    case 'portVlan':
      return !!d && getIface(d, spec.port)?.vlan === Number(spec.vlan);
    case 'dhcp':
      return !!d && d.dhcp && d.ifaces.some(hasIp);
    case 'dns': {
      const n = spec.name.trim().toLowerCase().replace(/\.$/, '');
      return !!d && d.dnsCache.some((r) => r.name.toLowerCase().replace(/\.$/, '') === n);
    }
  }
}

/** Co jest nie tak z warunkiem w tej sieci (pusta wartość = w porządku). Pokazuje to formularz nauczyciela. */
export function checkProblem(spec: CheckSpec, net: Network): string {
  const o = spec as unknown as Record<string, string | number>;
  for (const f of CHECKS[spec.type].fields) {
    const v = o[f.key];
    if (v === '' || v === undefined || (f.kind === 'number' && !(Number(v) > 0))) return `uzupełnij pole „${f.label}”`;
    if (f.kind === 'device' && !devByName(net, String(v))) return `w sieci nie ma urządzenia ${v}`;
  }
  if (spec.type === 'portVlan') {
    const d = devByName(net, spec.device)!;
    if (d.type !== 'switch') return `${d.name} nie jest przełącznikiem`;
    if (!getIface(d, spec.port)) return `${d.name} nie ma portu ${spec.port}`;
  }
  return '';
}

/** Zadania scenariusza nauczyciela w postaci zadań symulatora (z funkcją sprawdzenia). */
export function lessonTasks(l: Lesson): Task[] {
  return l.tasks.map((t) => {
    const spec = t.check;
    return { text: t.text, hint: t.hint || undefined, check: spec ? (c: CheckCtx) => runCheck(spec, c) : undefined };
  });
}

// ---------- plik sieci ----------

export const FILE_VERSION = 3;

export interface NetFile {
  format: 'netsim';
  version: number;
  /** scenariusz nauczyciela (tylko gdy sieć go ma) */
  scenario?: Omit<Lesson, 'start'>;
  packs: PackSet;
  net: Network;
}

/** Zawartość pliku do zapisu: scenariusz idzie na początek pliku, żeby nauczyciel łatwo go znalazł. */
export function netFile(net: Network, packs: PackSet): NetFile {
  const n = clone(net);
  const l = n.lesson;
  delete n.lesson;
  return {
    format: 'netsim',
    version: FILE_VERSION,
    ...(l ? { scenario: { title: l.title, level: l.level, description: l.description, tasks: l.tasks } } : {}),
    packs,
    net: n,
  };
}

const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');

function readCheck(v: unknown): CheckSpec | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const type = o.type as CheckType;
  if (typeof type !== 'string' || !Object.prototype.hasOwnProperty.call(CHECKS, type)) return undefined;
  const out: Record<string, unknown> = { type };
  for (const f of CHECKS[type].fields) out[f.key] = f.kind === 'number' ? Number(o[f.key]) || 0 : str(o[f.key], 200);
  return out as unknown as CheckSpec;
}

/** Odczyt scenariusza z pliku: tylko znane pola, nieznane warunki zamieniają się w zadania zaznaczane przez ucznia. */
export function readLesson(v: unknown, warn: (m: string) => void = () => {}): Lesson | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const tasks = (Array.isArray(o.tasks) ? o.tasks : []).slice(0, 100).flatMap((t, i): LessonTask[] => {
    if (!t || typeof t !== 'object') return [];
    const r = t as Record<string, unknown>;
    const check = readCheck(r.check);
    if (r.check && !check) warn(`zadanie ${i + 1}: nieznany warunek – uczeń zaznaczy je sam`);
    const task: LessonTask = { text: str(r.text, 500) };
    if (str(r.hint)) task.hint = str(r.hint);
    if (check) task.check = check;
    return [task];
  });
  return {
    title: str(o.title, 120) || 'Scenariusz bez tytułu',
    level: LEVELS.includes(o.level as Level) ? (o.level as Level) : 'podstawowy',
    description: str(o.description, 5000),
    tasks,
  };
}

/** Odczyt pliku sieci (wersje 1–3). Rzuca błąd z opisem dla ucznia, gdy plik nie jest siecią. */
export function readNetFile(text: string): { net: Network; packs?: Partial<PackSet>; lesson?: Lesson; warnings: string[] } {
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(text);
  } catch {
    throw new Error('plik nie jest w formacie JSON');
  }
  const n = (o?.net ?? o) as Network;
  if (!n || !Array.isArray(n.devices) || !Array.isArray(n.links)) throw new Error('w pliku nie ma sieci (brak urządzeń i kabli)');
  const warnings: string[] = [];
  const net = normalizeNet(clone(n));
  delete net.lesson;
  const lesson = typeof o.scenario === 'object' ? readLesson(o.scenario, (m) => warnings.push(m)) : undefined;
  if (lesson) lesson.start = clone(net);
  const packs = o.packs && typeof o.packs === 'object' ? (o.packs as Partial<PackSet>) : undefined;
  return { net, packs, lesson, warnings };
}
