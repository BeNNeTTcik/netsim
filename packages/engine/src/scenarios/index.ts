// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Rejestr scenariuszy i budowanie sieci z ich opisu.
// Nowy scenariusz: utwórz plik w tym folderze (wzór: dhcp.ts) i dopisz go do ENTRIES (id, nazwy, poziom, import()).

import { runCommand, CliActions } from '../cli';
import { Device, Network, connect, createDevice, emptyNetwork } from '../model';
import { Sim } from '../engine';
import { ALL_PACKS, PackSet, packSet } from '../packs';
import { startFtp, startHttp, startMailCheck, startMailSend, startPrint } from '../apps';
import { newNote } from '../noteData';
import type { Scenario, Task, Variant } from './types';

export type { Task, Scenario, Variant } from './types';
export { EXTRA_SCENARIOS } from './config';

/** dane scenariusza potrzebne przed wczytaniem jego pliku: pasek „Scenariusz” i link do scenariusza */
export interface ScenarioMeta {
  id: string;
  short: string;
  title: string;
  level: Scenario['level'];
  base?: boolean;
}

type Entry = ScenarioMeta & { load: () => Promise<{ default: Scenario }> };

/**
 * Rejestr scenariuszy w kolejności na pasku („Pusty projekt” na końcu).
 * Treść scenariusza (urządzenia, warianty, zadania) wczytuje się przez import() dopiero przy otwarciu,
 * więc nie zwiększa paczki startowej. Nazwy i poziom muszą być takie jak w pliku scenariusza (pilnuje scenarios.test.ts).
 */
const ENTRIES: Entry[] = [
  { id: 'lan', short: 'LAN i ARP', title: 'Sieć lokalna: ARP i ping', level: 'podstawowy', base: true, load: () => import('./lan') },
  { id: 'routing', short: 'Router', title: 'Dwie sieci i router', level: 'podstawowy', base: true, load: () => import('./routing') },
  { id: 'dhcp', short: 'DHCP', title: 'Automatyczna adresacja: DHCP', level: 'średni', load: () => import('./dhcp') },
  { id: 'static', short: 'Trasy statyczne', title: 'Dwa routery: trasy statyczne', level: 'średni', load: () => import('./static') },
  { id: 'vlan', short: 'VLAN', title: 'VLAN-y: izolacja w jednym przełączniku', level: 'zaawansowany', load: () => import('./vlan') },
  { id: 'vlan-acl', short: 'VLAN + ACL', title: 'Router-on-a-stick, DHCP i listy ACL', level: 'zaawansowany', load: () => import('./vlanAcl') },
  { id: 'services', short: 'Usługi', title: 'Serwer i usługi sieciowe', level: 'średni', load: () => import('./services') },
  { id: 'relay', short: 'DHCP relay', title: 'DHCP przez router (przekaźnik)', level: 'zaawansowany', load: () => import('./relay') },
  { id: 'ipv6', short: 'IPv6', title: 'IPv6: SLAAC i NDP', level: 'średni', load: () => import('./ipv6') },
  { id: 'dual', short: 'Dual stack', title: 'Dual stack: IPv4 i IPv6 razem', level: 'zaawansowany', load: () => import('./dual') },
  { id: 'transport', short: 'TCP i UDP', title: 'Transport: TCP i UDP', level: 'średni', load: () => import('./transport') },
  {
    id: 'routing-dyn',
    short: 'Routing: statyczny, RIP, OSPF',
    title: 'Routing statyczny i dynamiczny: RIP i OSPF',
    level: 'średni',
    load: () => import('./routingDyn'),
  },
  { id: 'nat', short: 'NAT i PAT', title: 'Translacja adresów: NAT statyczny, dynamiczny i PAT', level: 'średni', load: () => import('./nat') },
  {
    id: 'usterki-hosty',
    short: 'Usterki: komputery',
    title: 'Rozwiązywanie problemów: konfiguracja komputerów',
    level: 'średni',
    load: () => import('./usterkiHosty'),
  },
  {
    id: 'usterki-dns',
    short: 'Usterki: DNS',
    title: 'Rozwiązywanie problemów: nazwy się nie rozwiązują (DNS)',
    level: 'średni',
    load: () => import('./usterkiDns'),
  },
  { id: 'tunnel', short: 'Tunel 6in4', title: 'Tunelowanie: IPv6 przez sieć IPv4 (6in4)', level: 'zaawansowany', load: () => import('./tunnel') },
  { id: 'nat64', short: 'NAT64 + DNS64', title: 'Translacja: NAT64 z DNS64', level: 'zaawansowany', load: () => import('./nat64') },
  { id: 'security', short: 'Bezpieczeństwo', title: 'Bezpieczeństwo w sieci lokalnej', level: 'zaawansowany', load: () => import('./security') },
  {
    id: 'segmentacja',
    short: 'Segmentacja fizyczna',
    title: 'Segmentacja sieci szkolnej – Etap 1: segmentacja fizyczna',
    level: 'podstawowy',
    load: () => import('./segmentacja'),
  },
  { id: 'empty', short: 'Pusty projekt', title: 'Pusty projekt', level: 'podstawowy', base: true, load: () => import('./empty') },
];

/** lista scenariuszy (bez treści) w kolejności na pasku */
export const SCENARIO_LIST: ScenarioMeta[] = ENTRIES.map(({ load: _load, ...m }) => m);

/** identyfikator istniejącego scenariusza: nieznany zamienia się na pierwszy z listy */
export const resolveScenarioId = (id: string) => (ENTRIES.some((e) => e.id === id) ? id : ENTRIES[0].id);

const LOADED = new Map<string, Scenario>();
const PENDING = new Map<string, Promise<Scenario>>();

/** wczytuje plik scenariusza (raz; kolejne wywołania zwracają ten sam wynik) */
export function loadScenario(id: string): Promise<Scenario> {
  const e = ENTRIES.find((x) => x.id === resolveScenarioId(id))!;
  const done = LOADED.get(e.id);
  if (done) return Promise.resolve(done);
  let p = PENDING.get(e.id);
  if (!p) {
    p = e.load().then((m) => {
      LOADED.set(e.id, m.default);
      PENDING.delete(e.id);
      return m.default;
    });
    p.catch(() => PENDING.delete(e.id));
    PENDING.set(e.id, p);
  }
  return p;
}

/** wczytuje wszystkie scenariusze (testy, link do scenariusza); wynik w kolejności na pasku */
export const loadAllScenarios = (): Promise<Scenario[]> => Promise.all(ENTRIES.map((e) => loadScenario(e.id)));

/** czy plik scenariusza jest już wczytany */
export const scenarioLoaded = (id: string) => LOADED.has(resolveScenarioId(id));

/** wczytany scenariusz; nieznany identyfikator – pierwszy z listy. Najpierw trzeba wywołać loadScenario(). */
export function scenarioById(id: string): Scenario {
  const sc = LOADED.get(resolveScenarioId(id));
  if (!sc) throw new Error(`scenariusz „${id}” nie jest wczytany – najpierw loadScenario()`);
  return sc;
}

/** wariant scenariusza: podany (jeśli istnieje), w przeciwnym razie `start`, a w ostateczności pierwszy */
export function variantOf(sc: Scenario, id?: string): Variant | undefined {
  const vs = sc.variants ?? [];
  return vs.find((v) => v.id === id) ?? vs.find((v) => v.id === sc.start) ?? vs[0];
}

/** zadania scenariusza razem z zadaniami wybranego wariantu */
export function tasksOf(sc: Scenario, variant?: string): Task[] {
  return [...sc.tasks, ...(variantOf(sc, variant)?.tasks ?? [])];
}

/** podpis stanu początkowego – gdy plik scenariusza się zmieni, zapisany w przeglądarce stan jest porzucany */
export function scenarioSig(id: string, variant?: string) {
  const sc = scenarioById(id);
  const v = variantOf(sc, variant);
  const text = JSON.stringify({ d: sc.devices, l: sc.links, z: sc.zones, p: sc.packs, v });
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return `${v?.id ?? '-'}:${(h >>> 0).toString(36)}`;
}

/** polecenia z bloku tekstu: jedno w wierszu, bez pustych wierszy i komentarzy (#) */
export const commandLines = (text?: string) =>
  (text ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

/** scenariusze projektowano na płótnie 960×560 – umieszczamy je na środku większego obszaru roboczego */
const OX = 720;
const OY = 520;

/**
 * Buduje sieć scenariusza: urządzenia, kable, obszary, konfiguracja bazowa, potem wariant.
 * Polecenia wywołujące ruch (dhcp-client start, ipv6 autoconf, ping…) wykonują się „po cichu” –
 * zostaje ich skutek (adresy, tablice ARP i MAC), a zdarzenia nie trafiają na listę.
 * Zwraca też ostrzeżenia o błędnych poleceniach (symulator wypisuje je w konsoli przeglądarki).
 */
export function buildScenarioChecked(id: string, variant?: string): { net: Network; warnings: string[] } {
  const sc = scenarioById(id);
  const net = emptyNetwork();
  const warnings: string[] = [];
  const where = `scenarios/${sc.id}`;
  const byName = new Map<string, Device>();

  const v = variantOf(sc, variant);
  // wariant może dołożyć urządzenia, kable i obszary (np. router w kolejnym kroku ćwiczenia)
  const devices = { ...sc.devices, ...(v?.devices ?? {}) };
  for (const [name, spec] of Object.entries(devices)) {
    const d = createDevice(net, spec.type, spec.x + OX, spec.y + OY, name);
    if (spec.dhcp) d.dhcp = true;
    if (spec.os && spec.type === 'pc') d.os = spec.os;
    byName.set(name, d);
  }
  for (const z of [...(sc.zones ?? []), ...(v?.zones ?? [])]) newNote(net, 'zone', z.x + OX, z.y + OY, { w: z.w, h: z.h, text: z.text, color: z.color });
  for (const [a, b] of [...(sc.links ?? []), ...(v?.links ?? [])]) {
    const [an, ai] = a.split(':');
    const [bn, bi] = b.split(':');
    const da = byName.get(an);
    const db = byName.get(bn);
    if (!da || !db) {
      warnings.push(`${where}: kabel ${a} – ${b}: nie ma urządzenia ${da ? bn : an}`);
      continue;
    }
    const r = connect(net, da.id, db.id, ai, bi);
    if (typeof r === 'string') warnings.push(`${where}: kabel ${a} – ${b}: ${r}`);
  }

  const packs: PackSet = packSet(sc.packs);
  const idRef = { current: 1 };
  let t = 0;
  const exec = (name: string, text: string | undefined, label: string) => {
    const d = byName.get(name);
    if (!d) {
      warnings.push(`${label}: nie ma urządzenia „${name}”`);
      return;
    }
    for (const line of commandLines(text)) {
      const jobs: ((s: Sim) => void)[] = [];
      const act: CliActions = {
        ping: (dd, h, n, v) => jobs.push((s) => s.startPing(dd, h, n, v)),
        trace: (dd, h, v) => jobs.push((s) => s.startTrace(dd, h, v)),
        dhcp: (dd) => jobs.push((s) => s.startDhcp(dd)),
        autoconf: (dd) => jobs.push((s) => s.startAutoconf(dd)),
        dot1x: (dd, u, pw) => jobs.push((s) => s.startDot1x(dd, u, pw)),
        dot1xOff: (dd) => jobs.push((s) => s.stopDot1x(dd)),
        lookup: (dd, n, ty) => jobs.push((s) => s.startLookup(dd, n, ty)),
        http: (dd, h, p, sec, v) => jobs.push((s) => startHttp(s, dd, h, p, sec, v)),
        ftp: (dd, h, op, v) => jobs.push((s) => startFtp(s, dd, h, op, v)),
        mailSend: (dd, to, subj) => jobs.push((s) => startMailSend(s, dd, to, subj, `Wiadomość od ${dd.name}`)),
        mailCheck: (dd) => jobs.push((s) => startMailCheck(s, dd)),
        ntp: (dd, h) => jobs.push((s) => s.startNtp(dd, h)),
        print: (dd, h, doc, v) => jobs.push((s) => startPrint(s, dd, h, doc, v)),
        tcpSend: (dd, h, port, size, v) => jobs.push((s) => s.startTcpSend(dd, h, port, size, v)),
        udpSend: (dd, h, port, size, v) => jobs.push((s) => s.startUdpSend(dd, h, port, size, v)),
        routing: (dd) => jobs.push((s) => s.startRouting(dd)),
      };
      const r = runCommand(net, d, line, act, ALL_PACKS);
      if (r.error) warnings.push(`${label}, ${name}: „${line}” – ${r.lines.map((l) => l.text).join(' ')}`);
      if (jobs.length) {
        const s = new Sim(net, t, 0, idRef);
        s.packs = packs;
        jobs.forEach((j) => j(s));
        s.runAll();
        t = Math.ceil(s.endTime);
      }
    }
  };

  for (const [name, spec] of Object.entries(devices)) exec(name, spec.config, where);
  if (v?.config) for (const [name, text] of Object.entries(v.config)) exec(name, text, `${where}, wariant „${v.id}”`);
  return { net, warnings };
}

export function buildScenario(id: string, variant?: string): Network {
  const { net, warnings } = buildScenarioChecked(id, variant);
  for (const w of warnings) console.warn(`[symulator] ${w}`);
  return net;
}

/**
 * Scenariusze widoczne na pasku: bazowe + wskazane w `extra` (oraz `current`, jeśli strona otwiera ukryty scenariusz).
 * Kolejność zawsze jak w SCENARIO_LIST.
 */
export function visibleScenarios(extra: readonly string[], current?: string): ScenarioMeta[] {
  const want = new Set([...extra, ...(current ? [current] : [])]);
  return SCENARIO_LIST.filter((s) => s.base || want.has(s.id));
}
