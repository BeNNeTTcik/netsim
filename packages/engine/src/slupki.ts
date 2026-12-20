// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Tryb „Słupki” – wiersz poleceń routerów i przełączników z poziomami dostępu:
//   R1>                 podstawowy: podgląd, ping, traceroute
//   R1#                 uprzywilejowany (enable): pełny podgląd, czyszczenie tablic
//   R1(config)#         konfiguracja urządzenia (configure terminal)
//   R1(config-if)#      konfiguracja interfejsu (interface GigabitEthernet0/0)
//   R1(config-router)#  routing dynamiczny (router rip / router ospf 1)
//   R1(dhcp-config)#    pula DHCP (ip dhcp pool LAN)
//   R1(config-vlan)#    VLAN na przełączniku (vlan 10)
// Polecenia można skracać do jednoznacznego początku (conf t, sh ip ro, int GigabitEthernet0/0, no shut).
// Każde polecenie Słupków jest tłumaczone na wewnętrzne polecenie symulatora (cli.ts) – z tych samych korzysta
// okno urządzenia, scenariusze i zapis topologii. Uproszczenia względem prawdziwych urządzeń opisuje pomoc poleceń.

import type { CliLine, CliResult } from './cli';
import {
  Device,
  DeviceType,
  IFACE_KINDS,
  Iface,
  STATUS_LABEL,
  cidr,
  fam,
  findIfaceByName,
  hasIp,
  ifaceKind,
  ifaceSpeed,
  ifaceStatus,
  intToIp,
  ipToInt,
  maskToPrefix,
  prefixToMask,
  isVirtual,
  shortIfName,
  vlanList,
} from './model';
import { formatEntry, numberedKind } from './acl';
import type { PackId } from './packs';
import { OsCtx, didYouMean, dotted, e, o, res, tip } from './osutil';

export type SlupkiMode = 'user' | 'priv' | 'config' | 'if' | 'rip' | 'ospf' | 'dhcp' | 'vlan' | 'acl';

interface PoolDraft {
  name: string;
  net?: string;
  gw?: string;
  dns?: string;
  from?: string;
  to?: string;
}

interface State {
  mode: SlupkiMode;
  iface?: string;
  /** interface range: polecenia trybu interfejsu działają na każdym porcie z listy */
  range?: string[];
  pool?: PoolDraft;
  vlan?: number;
  /** nazwa listy ACL edytowanej w trybie ip access-list */
  acl?: string;
}

/** stan sesji terminala – tylko w pamięci (po wczytaniu projektu terminal zaczyna od trybu podstawowego) */
const STATE = new WeakMap<Device, State>();
const st = (d: Device): State => {
  let s = STATE.get(d);
  if (!s) STATE.set(d, (s = { mode: 'user' }));
  return s;
};

export const isSlupki = (d: Device) => d.type === 'router' || d.type === 'switch';

const SUFFIX: Record<SlupkiMode, string> = {
  user: '>',
  priv: '#',
  config: '(config)#',
  if: '(config-if)#',
  rip: '(config-router)#',
  ospf: '(config-router)#',
  dhcp: '(dhcp-config)#',
  vlan: '(config-vlan)#',
  acl: '(config-ext-nacl)#',
};

export function slupkiPrompt(d: Device): string {
  const s = st(d);
  if (s.mode === 'if' && s.range) return `${d.name}(config-if-range)#`;
  if (s.mode === 'if' && s.iface && getIfaceExact(d, s.iface)?.parent) return `${d.name}(config-subif)#`;
  if (s.mode === 'acl' && !d.acls?.find((a) => a.name === s.acl)?.extended) return `${d.name}(config-std-nacl)#`;
  return `${d.name}${SUFFIX[s.mode]}`;
}

const MODE_NAME: Record<SlupkiMode, string> = {
  user: 'podstawowym (>)',
  priv: 'uprzywilejowanym (#)',
  config: 'konfiguracji (config)',
  if: 'konfiguracji interfejsu (config-if)',
  rip: 'konfiguracji RIP (config-router)',
  ospf: 'konfiguracji OSPF (config-router)',
  dhcp: 'konfiguracji puli DHCP (dhcp-config)',
  vlan: 'konfiguracji VLAN-u (config-vlan)',
  acl: 'konfiguracji listy ACL (config-ext-nacl / config-std-nacl)',
};

/** jak dojść do trybu – podpowiedź, gdy polecenie należy do innego trybu */
const HOW_TO: Record<SlupkiMode, string> = {
  user: 'disable',
  priv: 'enable',
  config: 'configure terminal',
  if: 'interface <nazwa>  (w trybie config)',
  rip: 'router rip  (w trybie config)',
  ospf: 'router ospf 1  (w trybie config)',
  dhcp: 'ip dhcp pool <nazwa>  (w trybie config)',
  vlan: 'vlan <numer>  (w trybie config)',
  acl: 'ip access-list extended <nazwa>  (w trybie config)',
};

// ---------- opis poleceń ----------

interface X {
  c: OsCtx;
  d: Device;
  s: State;
  /** argumenty po słowach polecenia */
  a: string[];
}

interface Cmd {
  modes: SlupkiMode[];
  words: string[];
  /** składnia argumentów do pomocy */
  args?: string;
  about: string;
  for?: DeviceType[];
  pack?: PackId | PackId[];
  run: (x: X) => CliLine[];
}

const ROUTER: DeviceType[] = ['router'];
const SWITCH: DeviceType[] = ['switch'];
const VIEW: SlupkiMode[] = ['user', 'priv'];
const CONFIG_ALL: SlupkiMode[] = ['config', 'if', 'rip', 'ospf', 'dhcp', 'vlan', 'acl'];

const ipv4 = (s: string | undefined) => !!s && fam(s) === 4;
const need = (what: string, syntax: string): CliLine[] => [e(`brakuje ${what}`), tip(syntax)];

/** wynik polecenia symulatora: wiersze wyniku i błędu; wskazówki symulatora pomijamy, bo podają jego własną składnię */
function sim(x: X, line: string, quiet = false): CliLine[] {
  const r = x.c.sim(line);
  if (r.error) return r.lines.filter((l) => l.kind === 'err');
  return quiet ? [] : r.lines.filter((l) => l.kind === 'out');
}

/** sieć z adresu i maski albo zapisu /prefiks: „192.168.1.0 255.255.255.0” → „192.168.1.0/24” */
function netArg(a: string[], i: number): { net: string; used: number } | null {
  const v = a[i];
  if (!v) return null;
  if (v.includes('/')) return { net: v, used: 1 };
  if (!ipv4(v)) return null;
  const p = a[i + 1] && ipv4(a[i + 1]) ? maskToPrefix(a[i + 1]) : null;
  if (p === null) return null;
  return { net: `${networkOf(v, p)}/${p}`, used: 2 };
}

function networkOf(ip: string, p: number) {
  const n = ipToInt(ip) ?? 0;
  const m = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
  return intToIp((n & m) >>> 0);
}

/** maska odwrotna (wildcard) → prefiks: 0.0.0.255 → 24 */
function wildcardPrefix(w: string): number | null {
  const n = ipToInt(w);
  if (n === null) return null;
  return maskToPrefix(intToIp(~n >>> 0));
}

/** prefiks klasowy dla „network” w RIP bez maski: A → /8, B → /16, C → /24 */
function classful(ip: string) {
  const first = Number(ip.split('.')[0]);
  return first < 128 ? 8 : first < 192 ? 16 : 24;
}

function ifaceOf(x: X) {
  return x.d.ifaces.find((i) => i.name === x.s.iface)!;
}

/** pula DHCP: po każdej zmianie – gdy są wszystkie dane – pula w symulatorze jest tworzona na nowo */
function applyPool(x: X): CliLine[] {
  const p = x.s.pool!;
  const missing = [!p.net && 'network', !p.gw && 'default-router'].filter(Boolean) as string[];
  if (missing.length) return [o(`Pula ${p.name} czeka na: ${missing.join(', ')}.`)];
  if (x.d.pools.some((q) => q.name === p.name)) x.c.sim(`dhcp-server del ${p.name}`);
  // bez „range” pula obejmuje całą sieć – adresy wyłączasz przez ip dhcp excluded-address
  const [net, pre] = p.net!.split('/');
  const n = ipToInt(net) ?? 0;
  const size = 2 ** (32 - Number(pre));
  const from = p.from ?? intToIp((n + 1) >>> 0);
  const to = p.to ?? intToIp((n + size - 2) >>> 0);
  return sim(x, `dhcp-server add ${p.name} net ${p.net} gw ${p.gw} range ${from}-${to}${p.dns ? ` dns ${p.dns}` : ''}`);
}

function poolDraft(d: Device, name: string): PoolDraft {
  const p = d.pools.find((q) => q.name === name);
  if (!p) return { name };
  const n = ipToInt(p.network) ?? 0;
  const size = 2 ** (32 - maskToPrefix(p.mask)!);
  const whole = p.start === intToIp((n + 1) >>> 0) && p.end === intToIp((n + size - 2) >>> 0);
  return { name, net: cidr(p.network, p.mask), gw: p.gateway, dns: p.dns || undefined, ...(whole ? {} : { from: p.start, to: p.end }) };
}

/** tabela w układzie wyników symulatora: nagłówek, kreski, kolumny rozdzielone dwiema spacjami */
function table(head: string[], rows: string[][]): CliLine[] {
  const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)));
  const line = (r: string[]) =>
    r
      .map((c, i) => (c ?? '').padEnd(w[i]))
      .join('  ')
      .trimEnd();
  return [o(line(head)), o(line(w.map((n) => '-'.repeat(n)))), ...rows.map((r) => o(line(r)))];
}

/** interfejs z pełnej nazwy albo skrótu: „GigabitEthernet0/3”, „gi0/3”, „g0/3”, na przełączniku też „3” */
function portOf(d: Device, name: string | undefined): Iface | undefined {
  return findIfaceByName(d, name);
}

const noPort = (d: Device, name: string | undefined): CliLine[] => [
  e(name ? `urządzenie nie ma portu „${name}”` : 'podaj nazwę portu'),
  tip(`porty: ${d.ifaces.map((f) => f.name).join(', ')}`),
];

/** co jest po drugiej stronie kabla: „SW2 GigabitEthernet0/8” albo „-” */
function peer(x: X, i: Iface): string {
  const l = x.c.net.links.find((k) => (k.a.dev === x.d.id && k.a.iface === i.name) || (k.b.dev === x.d.id && k.b.iface === i.name));
  if (!l) return '-';
  const end = l.a.dev === x.d.id && l.a.iface === i.name ? l.b : l.a;
  return `${x.c.net.devices.find((v) => v.id === end.dev)?.name ?? '?'} ${shortIfName(end.iface)}`;
}

/** „interface <p>” albo „vlan <n>” na końcu polecenia: filtr wierszy tablicy MAC */
function macFilter(x: X): { ok: true; keep: (m: { port: string; vlan: number }) => boolean; what: string } | { ok: false; lines: CliLine[] } {
  const a = x.a.filter((w) => w.toLowerCase() !== 'dynamic');
  const k = a[0]?.toLowerCase();
  if (!k) return { ok: true, keep: () => true, what: '' };
  if ('interface'.startsWith(k)) {
    const i = portOf(x.d, a[1]);
    return i ? { ok: true, keep: (m) => m.port === i.name, what: ` na porcie ${i.name}` } : { ok: false, lines: noPort(x.d, a[1]) };
  }
  if ('vlan'.startsWith(k)) {
    const v = Number(a[1]);
    return Number.isInteger(v)
      ? { ok: true, keep: (m) => m.vlan === v, what: ` w VLAN-ie ${v}` }
      : { ok: false, lines: need('numeru VLAN-u', 'np. show mac address-table vlan 10') };
  }
  return { ok: false, lines: [e(`nie znam filtru „${a[0]}”`), tip('dalej: dynamic | interface <port> | vlan <numer>')] };
}

const CMDS: Cmd[] = [
  // ----- poziomy dostępu i poruszanie się między trybami -----
  {
    modes: ['user'],
    words: ['enable'],
    about: 'przejście do trybu uprzywilejowanego (#) – pełny podgląd i dostęp do konfiguracji',
    run: (x) => ((x.s.mode = 'priv'), []),
  },
  {
    modes: ['priv'],
    words: ['disable'],
    about: 'powrót do trybu podstawowego (>)',
    run: (x) => ((x.s.mode = 'user'), []),
  },
  {
    modes: ['priv'],
    words: ['configure', 'terminal'],
    about: 'wejście w konfigurację urządzenia; zmiany działają od razu',
    run: (x) => ((x.s.mode = 'config'), []),
  },
  {
    modes: [...CONFIG_ALL],
    words: ['exit'],
    about: 'o jeden tryb w górę (z interfejsu do config, z config do #)',
    run: (x) => {
      x.s.mode = x.s.mode === 'config' ? 'priv' : 'config';
      x.s.iface = x.s.pool = x.s.vlan = x.s.range = x.s.acl = undefined;
      return [];
    },
  },
  {
    modes: ['user', 'priv'],
    words: ['exit'],
    about: 'koniec sesji – terminal wraca do trybu podstawowego',
    run: (x) => ((x.s.mode = 'user'), [o('Sesja zakończona. Terminal jest znowu w trybie podstawowym.')]),
  },
  {
    modes: [...CONFIG_ALL],
    words: ['end'],
    about: 'koniec konfiguracji – powrót prosto do trybu uprzywilejowanego (#)',
    run: (x) => {
      x.s.mode = 'priv';
      x.s.iface = x.s.pool = x.s.vlan = x.s.range = x.s.acl = undefined;
      return [];
    },
  },
  {
    modes: ['priv'],
    words: ['write', 'memory'],
    about: 'zapis konfiguracji – w symulatorze projekt zapisuje się sam, więc to tylko potwierdzenie',
    run: () => [o('Konfiguracja zapisana (symulator zapisuje projekt automatycznie).')],
  },
  {
    modes: ['priv'],
    words: ['copy', 'running-config', 'startup-config'],
    about: 'to samo co write memory',
    run: () => [o('Konfiguracja zapisana (symulator zapisuje projekt automatycznie).')],
  },

  // ----- podgląd -----
  {
    modes: VIEW,
    words: ['show', 'access-lists'],
    args: '[<lista>]',
    about: 'listy ACL z regułami, licznikami trafień i interfejsami, na których działają',
    for: ROUTER,
    pack: 'acl',
    run: (x) => aclLines(x, x.a[0]),
  },
  {
    modes: VIEW,
    words: ['show', 'ip', 'access-lists'],
    args: '[<lista>]',
    about: 'to samo co show access-lists',
    for: ROUTER,
    pack: 'acl',
    run: (x) => aclLines(x, x.a[0]),
  },
  {
    modes: VIEW,
    words: ['show', 'interfaces', 'trunk'],
    about: 'porty trunk: VLAN natywny i przepuszczane VLAN-y',
    for: SWITCH,
    pack: 'vlan',
    run: (x) => sim(x, 'show trunks'),
  },
  {
    modes: VIEW,
    words: ['show', 'running-config'],
    args: '[interface <nazwa>]',
    about: 'bieżąca konfiguracja zapisana poleceniami Słupków (tylko w trybie #); z interface – tylko jeden port',
    run: (x) => {
      if (x.s.mode === 'user') return [e('konfigurację widać dopiero w trybie uprzywilejowanym'), tip('enable')];
      const all = runningConfig(x);
      if (!x.a.length) return all.map(o);
      const i = 'interface'.startsWith(x.a[0].toLowerCase()) ? portOf(x.d, x.a[1]) : undefined;
      if (!i) return noPort(x.d, x.a[1]);
      const at = all.indexOf(`interface ${i.name}`);
      return all.slice(at, all.indexOf('!', at)).map(o);
    },
  },
  {
    modes: VIEW,
    words: ['show', 'interfaces'],
    args: '[<nazwa>]',
    about: 'interfejsy: stan, łącze, adres MAC; z nazwą – szczegóły jednego portu',
    run: (x) => {
      if (!x.a[0]) return sim(x, 'show interfaces');
      const i = portOf(x.d, x.a.join(''));
      if (!i) return noPort(x.d, x.a[0]);
      const sw = x.d.type === 'switch';
      return dotted([
        ['Interfejs', i.name],
        ['Prędkość', ifaceSpeed(i.name)],
        ['Opis', i.desc ?? '-'],
        ['Stan', i.errDisabled ? 'zablokowany po naruszeniu (clear port-security)' : i.up ? 'włączony' : 'wyłączony (shutdown)'],
        ['Łącze', STATUS_LABEL[ifaceStatus(x.c.net, x.d, i)]],
        ['Adres MAC', i.mac],
        ...(sw ? ([['VLAN', String(i.vlan)]] as [string, string][]) : []),
        ...(!sw && hasIp(i) ? ([['Adres IPv4', cidr(i.ip, i.mask)]] as [string, string][]) : []),
        ['Podłączony do', peer(x, i)],
        ...(sw ? ([['Adresy MAC na porcie', String(x.d.macTable.filter((m) => m.port === i.name).length)]] as [string, string][]) : []),
      ]).map(o);
    },
  },
  {
    modes: VIEW,
    words: ['show', 'interfaces', 'status'],
    about: 'wszystkie interfejsy w jednej tabeli: opis, stan, prędkość, VLAN i co jest po drugiej stronie kabla',
    run: (x) => {
      const sw = x.d.type === 'switch';
      return table(
        ['Interfejs', 'Opis', 'Stan', 'Prędkość', ...(sw ? ['VLAN'] : []), 'Podłączony do'],
        x.d.ifaces.map((i) => [
          shortIfName(i.name),
          i.desc ?? '',
          i.errDisabled ? 'zablokowany' : STATUS_LABEL[ifaceStatus(x.c.net, x.d, i)],
          ifaceSpeed(i.name),
          ...(sw ? [String(i.vlan)] : []),
          peer(x, i),
        ]),
      );
    },
  },
  {
    modes: VIEW,
    words: ['show', 'ip', 'interface', 'brief'],
    about: 'adresy IP interfejsów w skrócie',
    for: ROUTER,
    run: (x) => sim(x, 'show ip'),
  },
  {
    modes: VIEW,
    words: ['show', 'ip', 'route'],
    about: 'tablica routingu (sieci podłączone, trasy statyczne, RIP, OSPF)',
    for: ROUTER,
    run: (x) => sim(x, 'show routes'),
  },
  { modes: VIEW, words: ['show', 'arp'], about: 'tablica ARP: adres IP → adres MAC', for: ROUTER, pack: 'ipv4', run: (x) => sim(x, 'show arp') },
  {
    modes: VIEW,
    words: ['show', 'ipv6', 'neighbors'],
    about: 'sąsiedzi IPv6 (NDP)',
    for: ROUTER,
    pack: 'ipv6',
    run: (x) => sim(x, 'show neighbors'),
  },
  {
    modes: VIEW,
    words: ['show', 'mac', 'address-table'],
    args: '[dynamic] [interface <port> | vlan <numer>]',
    about: 'adresy MAC nauczone na portach; można zawęzić do portu albo VLAN-u (wszystkie wpisy są dynamiczne)',
    for: SWITCH,
    run: (x) => {
      const f = macFilter(x);
      if (!f.ok) return f.lines;
      const rows = x.d.macTable.filter(f.keep);
      if (!rows.length) return [o(`(brak adresów MAC${f.what})`)];
      return [
        ...table(
          ['VLAN', 'Adres MAC', 'Typ', 'Port'],
          rows.map((m) => [String(m.vlan), m.mac, 'dynamiczny', m.port]),
        ),
        o(''),
        o(`Adresów: ${rows.length}`),
      ];
    },
  },
  {
    modes: VIEW,
    words: ['show', 'mac', 'address-table', 'count'],
    about: 'ile adresów MAC przełącznik zna w każdym VLAN-ie',
    for: SWITCH,
    run: (x) => {
      const ids = [...new Set(x.d.vlans.map((v) => v.id))];
      return [
        ...table(
          ['VLAN', 'Adresów MAC'],
          ids.map((v) => [String(v), String(x.d.macTable.filter((m) => m.vlan === v).length)]),
        ),
        o(''),
        o(`Razem: ${x.d.macTable.length}`),
      ];
    },
  },
  {
    modes: VIEW,
    words: ['show', 'vlan'],
    args: '[brief | id <numer>]',
    about: 'VLAN-y i przypisane do nich porty; id – jeden VLAN',
    for: SWITCH,
    pack: 'vlan',
    run: (x) => {
      const k = x.a[0]?.toLowerCase();
      if (!k || 'brief'.startsWith(k)) return sim(x, 'show vlans');
      if (!'id'.startsWith(k)) return [e(`nie znam opcji „${x.a[0]}”`), tip('show vlan brief  |  show vlan id 10')];
      const v = x.d.vlans.find((y) => y.id === Number(x.a[1]));
      if (!v) return [e(`VLAN ${x.a[1] ?? '?'} nie istnieje`), tip(`VLAN-y: ${x.d.vlans.map((y) => y.id).join(', ')}`)];
      const ports = x.d.ifaces.filter((i) => i.vlan === v.id);
      return [
        ...dotted([
          ['VLAN', String(v.id)],
          ['Nazwa', v.name],
          ['Porty', ports.map((i) => i.name).join(', ') || '(brak)'],
          ['Adresy MAC w VLAN-ie', String(x.d.macTable.filter((m) => m.vlan === v.id).length)],
        ]).map(o),
      ];
    },
  },
  {
    modes: VIEW,
    words: ['show', 'ip', 'dhcp', 'binding'],
    about: 'pule DHCP i adresy wydane klientom',
    for: ROUTER,
    pack: 'dhcp',
    run: (x) => sim(x, 'show dhcp'),
  },
  {
    modes: VIEW,
    words: ['show', 'ip', 'nat', 'translations'],
    about: 'reguły NAT i aktywne tłumaczenia adresów',
    for: ROUTER,
    pack: 'nat',
    run: (x) => sim(x, 'show nat'),
  },
  {
    modes: VIEW,
    words: ['show', 'ip', 'rip'],
    about: 'sieci ogłaszane przez RIP i trasy od sąsiadów',
    for: ROUTER,
    pack: 'routing',
    run: (x) => sim(x, 'show rip'),
  },
  {
    modes: VIEW,
    words: ['show', 'ip', 'ospf'],
    about: 'OSPF: identyfikator, sąsiedzi, sieci i koszty',
    for: ROUTER,
    pack: 'routing',
    run: (x) => sim(x, 'show ospf'),
  },
  { modes: VIEW, words: ['show', 'tunnels'], about: 'tunele 6in4 / 4in6', for: ROUTER, pack: 'transition', run: (x) => sim(x, 'show tunnels') },
  { modes: VIEW, words: ['show', 'nat64'], about: 'stan NAT64 i jego tłumaczenia', for: ROUTER, pack: 'transition', run: (x) => sim(x, 'show nat64') },
  {
    modes: VIEW,
    words: ['show', 'port-security'],
    args: '[interface <port>]',
    about: 'zabezpieczenia przełącznika: ochrona DHCP, SAVI, RA-Guard, limity MAC, 802.1X; z interface – jeden port',
    for: SWITCH,
    pack: 'security',
    run: (x) => {
      if (!x.a.length) return sim(x, 'show security');
      const i = 'interface'.startsWith(x.a[0].toLowerCase()) ? portOf(x.d, x.a[1]) : undefined;
      if (!i) return noPort(x.d, x.a[1]);
      const learned = x.d.macTable.filter((m) => m.port === i.name).length;
      return dotted([
        ['Port', i.name],
        ['Limit adresów MAC', i.maxMac ? String(i.maxMac) : 'brak'],
        ['Po przekroczeniu', i.maxMac ? (i.onViolation === 'shutdown' ? 'wyłącz port' : 'odrzucaj ramki') : '-'],
        ['Adresy MAC na porcie', String(learned)],
        ['Naruszenia', String(i.violations ?? 0)],
        ['Stan portu', i.errDisabled ? 'zablokowany (clear port-security albo no shutdown)' : i.up ? 'działa' : 'wyłączony'],
        ['Port zaufany (DHCP, RA)', i.trusted ? 'tak' : 'nie'],
        ['802.1X', i.dot1x ? (i.authUser ? `zalogowany: ${i.authUser}` : 'czeka na logowanie') : 'wyłączone'],
      ]).map(o);
    },
  },
  {
    modes: VIEW,
    words: ['show', 'ip', 'dhcp', 'snooping', 'binding'],
    about: 'powiązania IP ↔ MAC ↔ port zebrane z odpowiedzi DHCP i dopisane ręcznie',
    for: SWITCH,
    pack: 'security',
    run: (x) => bindings(x, () => true),
  },
  {
    modes: VIEW,
    words: ['show', 'ip', 'dhcp', 'snooping'],
    about: 'czy ochrona DHCP jest włączona i które porty są zaufane',
    for: SWITCH,
    pack: 'security',
    run: (x) =>
      dotted([
        ['Ochrona DHCP', x.d.security.dhcpGuard ? 'włączona' : 'wyłączona'],
        [
          'Porty zaufane',
          x.d.ifaces
            .filter((i) => i.trusted)
            .map((i) => i.name)
            .join(', ') || '(brak)',
        ],
        ['Powiązania z DHCP', String(x.d.bindings.filter((b) => b.origin === 'dhcp').length)],
      ]).map(o),
  },
  {
    modes: VIEW,
    words: ['show', 'ip', 'source', 'binding'],
    about: 'powiązania, z których korzysta SAVI (weryfikacja źródła)',
    for: SWITCH,
    pack: 'security',
    run: (x) => [o(`SAVI: ${x.d.security.savi ? 'włączone' : 'wyłączone'}`), o(''), ...bindings(x, () => true)],
  },
  {
    modes: VIEW,
    words: ['show', 'dot1x'],
    about: 'porty z 802.1X i kto jest na nich zalogowany',
    for: SWITCH,
    pack: 'security',
    run: (x) => {
      const ports = x.d.ifaces.filter((i) => i.dot1x);
      if (!ports.length) return [o('(żaden port nie wymaga logowania 802.1X)')];
      return [
        ...table(
          ['Port', 'Stan', 'Użytkownik', 'MAC'],
          ports.map((i) => [i.name, i.authUser ? 'zalogowany' : 'czeka na logowanie', i.authUser ?? '-', i.authMac ?? '-']),
        ),
        o(''),
        o(`Konta: ${x.d.security.users.map((u) => u.name).join(', ') || '(brak – username <login> password <hasło>)'}`),
      ];
    },
  },
  { modes: VIEW, words: ['show', 'clock'], about: 'zegar urządzenia', for: ROUTER, run: (x) => sim(x, 'show clock') },

  // ----- narzędzia -----
  {
    modes: VIEW,
    words: ['ping'],
    args: '<adres | nazwa> [repeat <n>]',
    about: 'sprawdza, czy host odpowiada (ICMP echo)',
    for: ROUTER,
    run: (x) => {
      if (!x.a[0]) return need('adresu', 'ping <adres> [repeat <n>]');
      const n = x.a[1]?.toLowerCase() === 'repeat' && x.a[2] ? ` count ${x.a[2]}` : '';
      return sim(x, `ping ${x.a[0]}${n}`);
    },
  },
  {
    modes: VIEW,
    words: ['traceroute'],
    args: '<adres | nazwa>',
    about: 'pokazuje kolejne routery na drodze do hosta',
    for: ROUTER,
    run: (x) => (x.a[0] ? sim(x, `trace ${x.a[0]}`) : need('adresu', 'traceroute <adres>')),
  },
  {
    modes: ['priv'],
    words: ['clear', 'arp-cache'],
    about: 'czyści tablicę ARP',
    for: ROUTER,
    pack: 'ipv4',
    run: (x) => sim(x, 'arp flush'),
  },
  {
    modes: ['priv'],
    words: ['clear', 'ipv6', 'neighbors'],
    about: 'czyści tablicę sąsiadów IPv6',
    for: ROUTER,
    pack: 'ipv6',
    run: (x) => sim(x, 'neighbors flush'),
  },
  {
    modes: ['priv'],
    words: ['clear', 'mac', 'address-table'],
    args: '[dynamic] [interface <port> | vlan <numer>]',
    about: 'czyści tablicę MAC (całą, jednego portu albo VLAN-u) – przełącznik uczy się adresów od nowa',
    for: SWITCH,
    run: (x) => {
      const f = macFilter(x);
      if (!f.ok) return f.lines;
      const before = x.d.macTable.length;
      x.d.macTable = x.d.macTable.filter((m) => !f.keep(m));
      return [o(`Usunięto adresów MAC${f.what}: ${before - x.d.macTable.length}.`)];
    },
  },
  {
    modes: ['priv'],
    words: ['clear', 'ip', 'nat', 'translation'],
    about: 'usuwa aktywne tłumaczenia NAT (reguły zostają)',
    for: ROUTER,
    pack: 'nat',
    run: (x) => sim(x, 'nat flush'),
  },
  {
    modes: ['priv'],
    words: ['clear', 'nat64', 'translations'],
    about: 'usuwa aktywne tłumaczenia NAT64',
    for: ROUTER,
    pack: 'transition',
    run: (x) => sim(x, 'nat64 flush'),
  },
  {
    modes: ['priv'],
    words: ['clear', 'port-security'],
    args: '<port>',
    about: 'odblokowuje port wyłączony po naruszeniu limitu MAC',
    for: SWITCH,
    pack: 'security',
    run: (x) => (x.a[0] ? sim(x, `security port ${x.a[0]} reset`) : need('nazwy portu', 'clear port-security GigabitEthernet0/3')),
  },

  // ----- konfiguracja urządzenia -----
  {
    modes: ['config'],
    words: ['hostname'],
    args: '<nazwa>',
    about: 'zmienia nazwę urządzenia (widać ją w znaku zachęty)',
    run: (x) => (x.a[0] ? sim(x, `set hostname ${x.a[0]}`, true) : need('nazwy', 'hostname R1')),
  },
  {
    modes: ['config', 'if', 'dhcp', 'acl'],
    words: ['interface'],
    args: '<nazwa>',
    about: 'przejście do konfiguracji interfejsu: pełna nazwa albo skrót (GigabitEthernet0/1, gi0/1, g0/1, tun0)',
    run: (x) => {
      const n = x.a.join('');
      let i = findIfaceByName(x.d, n);
      const sub = /^(.+)\.(\d+)$/.exec(n);
      if (!i && sub && x.d.type === 'router' && x.c.packs.vlan) {
        const base = findIfaceByName(x.d, sub[1]);
        if (base && !isVirtual(base)) {
          const r = x.c.sim(`subif add ${base.name}.${Number(sub[2])}`);
          if (r.error) return r.lines.filter((l) => l.kind === 'err');
          i = getIfaceExact(x.d, `${base.name}.${Number(sub[2])}`);
        }
      }
      if (!i)
        return [
          e(n ? `urządzenie nie ma interfejsu „${n}”` : 'podaj nazwę interfejsu'),
          tip(`interfejsy: ${x.d.ifaces.map((f) => shortIfName(f.name)).join(', ')}`),
        ];
      x.s.mode = 'if';
      x.s.iface = i.name;
      x.s.range = x.s.pool = x.s.acl = undefined;
      return [];
    },
  },
  {
    modes: ['config', 'if'],
    words: ['interface', 'range'],
    args: '<interfejs> - <numer> [, <interfejs> …]',
    about: 'kilka interfejsów naraz, np. g0/1 - 4, g0/6 – kolejne polecenia działają na każdym z nich',
    run: (x) => {
      const r = parseRange(x.d, x.a.join(''));
      if (typeof r === 'string') return [e(r), tip('interface range g0/1 - 4, g0/6')];
      x.s.mode = 'if';
      x.s.iface = r[0];
      x.s.range = r;
      return [];
    },
  },
  {
    modes: ['config'],
    words: ['ip', 'route'],
    args: '<sieć> <maska> <następny skok>',
    about: 'trasa statyczna IPv4; 0.0.0.0 0.0.0.0 – trasa domyślna',
    for: ROUTER,
    pack: 'ipv4',
    run: (x) => {
      const n = netArg(x.a, 0);
      const via = n && x.a[n.used];
      if (!n || !via) return need('sieci, maski albo następnego skoku', 'ip route 192.168.2.0 255.255.255.0 10.0.0.2');
      return sim(x, `route add ${n.net === '0.0.0.0/0' ? 'default' : n.net} via ${via}`);
    },
  },
  {
    modes: ['config'],
    words: ['no', 'ip', 'route'],
    args: '<sieć> <maska>',
    about: 'usuwa trasę statyczną',
    for: ROUTER,
    pack: 'ipv4',
    run: (x) => {
      const n = netArg(x.a, 0);
      if (!n) return need('sieci i maski', 'no ip route 192.168.2.0 255.255.255.0');
      return sim(x, `route del ${n.net === '0.0.0.0/0' ? 'default' : n.net}`);
    },
  },
  {
    modes: ['config'],
    words: ['ipv6', 'route'],
    args: '<prefiks>/<długość> <następny skok>',
    about: 'trasa statyczna IPv6; ::/0 – trasa domyślna',
    for: ROUTER,
    pack: 'ipv6',
    run: (x) => {
      const [p, via] = x.a;
      if (!p?.includes('/') || !via) return need('prefiksu albo następnego skoku', 'ipv6 route 2001:db8:2::/64 2001:db8:ff::2');
      return sim(x, `route add ${p === '::/0' ? 'default' : p} via ${via}`);
    },
  },
  {
    modes: ['config'],
    words: ['no', 'ipv6', 'route'],
    args: '<prefiks>/<długość>',
    about: 'usuwa trasę IPv6',
    for: ROUTER,
    pack: 'ipv6',
    run: (x) => (x.a[0] ? sim(x, x.a[0] === '::/0' ? 'route del default -6' : `route del ${x.a[0]}`) : need('prefiksu', 'no ipv6 route 2001:db8:2::/64')),
  },
  {
    modes: ['config'],
    words: ['router', 'rip'],
    about: 'konfiguracja RIP (wersja 2): potem network <sieć>',
    for: ROUTER,
    pack: 'routing',
    run: (x) => ((x.s.mode = 'rip'), []),
  },
  {
    modes: ['config'],
    words: ['no', 'router', 'rip'],
    about: 'wyłącza RIP i usuwa jego trasy',
    for: ROUTER,
    pack: 'routing',
    run: (x) => sim(x, 'rip disable'),
  },
  {
    modes: ['config'],
    words: ['router', 'ospf'],
    args: '<nr procesu>',
    about: 'konfiguracja OSPF; numer procesu jest tylko lokalny (symulator ma jeden proces)',
    for: ROUTER,
    pack: 'routing',
    run: (x) => ((x.s.mode = 'ospf'), []),
  },
  {
    modes: ['config'],
    words: ['no', 'router', 'ospf'],
    args: '[nr procesu]',
    about: 'wyłącza OSPF i usuwa jego trasy',
    for: ROUTER,
    pack: 'routing',
    run: (x) => sim(x, 'ospf disable'),
  },
  {
    modes: ['config', 'dhcp'],
    words: ['ip', 'dhcp', 'pool'],
    args: '<nazwa>',
    about: 'tworzy albo zmienia pulę DHCP; potem network, default-router, range, dns-server',
    for: ROUTER,
    pack: 'dhcp',
    run: (x) => {
      if (!x.a[0]) return need('nazwy puli', 'ip dhcp pool LAN');
      x.s.mode = 'dhcp';
      x.s.pool = poolDraft(x.d, x.a[0]);
      return [];
    },
  },
  {
    modes: ['config'],
    words: ['ip', 'dhcp', 'excluded-address'],
    args: '<pierwszy adres> [<ostatni adres>]',
    about: 'adresy, których serwer DHCP nie wyda (brama, serwery, drukarki)',
    for: ROUTER,
    pack: 'dhcp',
    run: (x) =>
      ipv4(x.a[0]) ? sim(x, `dhcp-server exclude ${x.a.slice(0, 2).join(' ')}`, true) : need('adresu', 'ip dhcp excluded-address 192.168.10.1 192.168.10.99'),
  },
  {
    modes: ['config'],
    words: ['no', 'ip', 'dhcp', 'excluded-address'],
    args: '<pierwszy adres> [<ostatni adres>]',
    about: 'cofa wykluczenie adresów',
    for: ROUTER,
    pack: 'dhcp',
    run: (x) =>
      ipv4(x.a[0])
        ? sim(x, `dhcp-server include ${x.a.slice(0, 2).join(' ')}`, true)
        : need('adresu', 'no ip dhcp excluded-address 192.168.10.1 192.168.10.99'),
  },
  {
    modes: ['config'],
    words: ['access-list'],
    args: '<numer> permit | deny <reguła>',
    about: 'dopisuje regułę do listy numerowanej: 1–99 standardowa (źródło), 100–199 rozszerzona (protokół, źródło, cel, port)',
    for: ROUTER,
    pack: 'acl',
    run: (x) => {
      if (!numberedKind(x.a[0] ?? ''))
        return [e('numer listy: 1–99 (standardowa) albo 100–199 (rozszerzona)'), tip('access-list 10 permit 192.168.10.0 0.0.0.255')];
      return x.a.length > 1 ? sim(x, `acl rule ${x.a.join(' ')}`, true) : need('reguły', `access-list ${x.a[0]} permit any`);
    },
  },
  {
    modes: ['config'],
    words: ['no', 'access-list'],
    args: '<numer>',
    about: 'usuwa całą listę numerowaną',
    for: ROUTER,
    pack: 'acl',
    run: (x) => (x.a[0] ? sim(x, `acl delete ${x.a[0]}`, true) : need('numeru listy', 'no access-list 101')),
  },
  {
    modes: ['config', 'acl'],
    words: ['ip', 'access-list'],
    args: 'standard | extended <nazwa>',
    about: 'tworzy listę nazwaną (albo otwiera istniejącą) i przechodzi do dopisywania reguł permit / deny',
    for: ROUTER,
    pack: 'acl',
    run: (x) => {
      const kind = x.a[0]?.toLowerCase();
      if ((kind !== 'standard' && kind !== 'extended') || !x.a[1]) return need('rodzaju i nazwy listy', 'ip access-list extended VLAN10-IN');
      const r = sim(x, `acl create ${x.a[1]} ${kind}`, true);
      if (r.length) return r;
      x.s.mode = 'acl';
      x.s.acl = x.a[1];
      return [];
    },
  },
  {
    modes: ['config'],
    words: ['no', 'ip', 'access-list'],
    args: 'standard | extended <nazwa>',
    about: 'usuwa listę nazwaną',
    for: ROUTER,
    pack: 'acl',
    run: (x) => (x.a[1] ? sim(x, `acl delete ${x.a[1]}`, true) : need('nazwy listy', 'no ip access-list extended VLAN10-IN')),
  },
  {
    modes: ['acl'],
    words: ['permit'],
    args: '<reguła>',
    about: 'reguła przepuszczająca, np. permit ip any any albo permit tcp any any established',
    for: ROUTER,
    pack: 'acl',
    run: (x) => sim(x, `acl rule ${x.s.acl} permit ${x.a.join(' ')}`, true),
  },
  {
    modes: ['acl'],
    words: ['deny'],
    args: '<reguła>',
    about: 'reguła odrzucająca, np. deny ip 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255',
    for: ROUTER,
    pack: 'acl',
    run: (x) => sim(x, `acl rule ${x.s.acl} deny ${x.a.join(' ')}`, true),
  },
  {
    modes: ['config'],
    words: ['no', 'ip', 'dhcp', 'pool'],
    args: '<nazwa>',
    about: 'usuwa pulę DHCP',
    for: ROUTER,
    pack: 'dhcp',
    run: (x) => (x.a[0] ? sim(x, `dhcp-server del ${x.a[0]}`) : need('nazwy puli', 'no ip dhcp pool LAN')),
  },
  {
    modes: ['config', 'vlan'],
    words: ['vlan'],
    args: '<numer>',
    about: 'tworzy VLAN (1–4094) i przechodzi do jego konfiguracji',
    for: SWITCH,
    pack: 'vlan',
    run: (x) => {
      const id = Number(x.a[0]);
      if (!Number.isInteger(id) || id < 1 || id > 4094) return [e('numer VLAN-u musi być liczbą od 1 do 4094'), tip('vlan 10')];
      if (!x.d.vlans.some((v) => v.id === id)) {
        const r = sim(x, `vlan add ${id}`, true);
        if (r.length) return r;
      }
      x.s.mode = 'vlan';
      x.s.vlan = id;
      return [];
    },
  },
  {
    modes: ['config'],
    words: ['no', 'vlan'],
    args: '<numer>',
    about: 'usuwa VLAN; jego porty wracają do VLAN-u 1',
    for: SWITCH,
    pack: 'vlan',
    run: (x) => (x.a[0] ? sim(x, `vlan del ${x.a[0]}`) : need('numeru VLAN-u', 'no vlan 10')),
  },
  {
    modes: ['config'],
    words: ['ip', 'nat', 'inside', 'source', 'static'],
    args: '<adres lokalny> <adres globalny>',
    about: 'NAT statyczny 1:1 – host z sieci wewnętrznej widoczny z zewnątrz pod adresem globalnym',
    for: ROUTER,
    pack: 'nat',
    run: (x) =>
      x.a[1] ? sim(x, `nat static ${x.a[0]} ${x.a[1]}`) : need('adresu lokalnego albo globalnego', 'ip nat inside source static 192.168.10.100 203.0.113.100'),
  },
  {
    modes: ['config'],
    words: ['no', 'ip', 'nat', 'inside', 'source', 'static'],
    args: '<adres lokalny>',
    about: 'usuwa NAT statyczny',
    for: ROUTER,
    pack: 'nat',
    run: (x) => (x.a[0] ? sim(x, `nat del static ${x.a[0]}`) : need('adresu lokalnego', 'no ip nat inside source static 192.168.10.100')),
  },
  {
    modes: ['config'],
    words: ['ip', 'nat', 'pool'],
    args: '<nazwa> <pierwszy adres> <ostatni adres> [netmask <maska>]',
    about: 'pula adresów globalnych dla NAT dynamicznego (maska jest tylko informacją)',
    for: ROUTER,
    pack: 'nat',
    run: (x) => {
      const [name, from, to] = x.a;
      if (!name || !ipv4(from) || !ipv4(to)) return need('nazwy albo zakresu adresów', 'ip nat pool PULA 203.0.113.10 203.0.113.11 netmask 255.255.255.0');
      return sim(x, `nat pool ${name} ${from}-${to}`);
    },
  },
  {
    modes: ['config'],
    words: ['no', 'ip', 'nat', 'pool'],
    args: '<nazwa>',
    about: 'usuwa pulę NAT',
    for: ROUTER,
    pack: 'nat',
    run: (x) => (x.a[0] ? sim(x, `nat del pool ${x.a[0]}`) : need('nazwy puli', 'no ip nat pool PULA')),
  },
  {
    modes: ['config'],
    words: ['ip', 'nat', 'inside', 'source', 'network'],
    args: '<sieć> <maska> pool <nazwa> [overload] | interface <if> overload',
    about: 'NAT dynamiczny (adres z puli) albo PAT – wiele hostów pod jednym adresem; uproszczenie: zamiast listy dostępu podajesz od razu sieć wewnętrzną',
    for: ROUTER,
    pack: 'nat',
    run: (x) => {
      const n = netArg(x.a, 0);
      const rest = n ? x.a.slice(n.used).map((w) => w.toLowerCase()) : [];
      const how = rest[0] === 'pool' || rest[0] === 'interface' ? rest[0] : null;
      if (!n || !how || !x.a[n.used + 1])
        return need('sieci albo celu tłumaczenia', 'ip nat inside source network 192.168.10.0 255.255.255.0 interface GigabitEthernet0/1 overload');
      const target = x.a[n.used + 1];
      const over = rest.includes('overload') ? ' overload' : '';
      if (how === 'interface' && !over)
        return [
          e('tłumaczenie na adres interfejsu działa tylko z overload'),
          tip(`ip nat inside source network ${x.a.slice(0, n.used).join(' ')} interface ${target} overload`),
        ];
      return sim(x, `nat source ${n.net} ${how} ${target}${over}`);
    },
  },
  {
    modes: ['config'],
    words: ['no', 'ip', 'nat', 'inside', 'source', 'network'],
    args: '<sieć> <maska>',
    about: 'usuwa regułę NAT dynamicznego / PAT dla sieci',
    for: ROUTER,
    pack: 'nat',
    run: (x) => {
      const n = netArg(x.a, 0);
      return n ? sim(x, `nat del source ${n.net}`) : need('sieci i maski', 'no ip nat inside source network 192.168.10.0 255.255.255.0');
    },
  },
  {
    modes: ['config'],
    words: ['tunnel'],
    args: '<nazwa> mode 6in4 | 4in6 source <adres> destination <adres>',
    about: 'tworzy tunel (polecenie symulatora); potem interface <nazwa> i adres po stronie tunelu',
    for: ROUTER,
    pack: 'transition',
    run: (x) => {
      const [name, , mode] = x.a;
      const at = (w: string) => x.a[x.a.findIndex((v) => v.toLowerCase() === w) + 1];
      if (!name || !mode || !at('source') || !at('destination'))
        return need('nazwy, trybu albo końców tunelu', 'tunnel tun0 mode 6in4 source 203.0.113.1 destination 198.51.100.2');
      return sim(x, `tunnel add ${name} mode ${mode} local ${at('source')} remote ${at('destination')}`);
    },
  },
  {
    modes: ['config'],
    words: ['no', 'tunnel'],
    args: '<nazwa>',
    about: 'usuwa tunel',
    for: ROUTER,
    pack: 'transition',
    run: (x) => (x.a[0] ? sim(x, `tunnel del ${x.a[0]}`) : need('nazwy tunelu', 'no tunnel tun0')),
  },
  {
    modes: ['config'],
    words: ['nat64', 'prefix'],
    args: '<prefiks>/96 pool <adres IPv4>',
    about: 'włącza NAT64: pakiety IPv6 do prefiksu wychodzą jako IPv4 z adresu pool',
    for: ROUTER,
    pack: 'transition',
    run: (x) => {
      const pool = x.a[x.a.findIndex((v) => v.toLowerCase() === 'pool') + 1];
      if (!x.a[0]?.includes('/') || !pool) return need('prefiksu albo adresu pool', 'nat64 prefix 64:ff9b::/96 pool 192.0.2.1');
      return sim(x, `nat64 enable prefix ${x.a[0]} pool ${pool}`);
    },
  },
  { modes: ['config'], words: ['no', 'nat64'], about: 'wyłącza NAT64', for: ROUTER, pack: 'transition', run: (x) => sim(x, 'nat64 disable') },
  {
    modes: ['config'],
    words: ['ip', 'dhcp', 'snooping'],
    about: 'ochrona DHCP: odpowiedzi serwera DHCP przechodzą tylko przez porty zaufane',
    for: SWITCH,
    pack: 'security',
    run: (x) => sim(x, 'security dhcp-guard on'),
  },
  {
    modes: ['config'],
    words: ['no', 'ip', 'dhcp', 'snooping'],
    about: 'wyłącza ochronę DHCP',
    for: SWITCH,
    pack: 'security',
    run: (x) => sim(x, 'security dhcp-guard off'),
  },
  {
    modes: ['config'],
    words: ['ip', 'verify', 'source'],
    about: 'SAVI: przełącznik przepuszcza tylko ramki z adresem IP przypisanym do portu',
    for: SWITCH,
    pack: 'security',
    run: (x) => sim(x, 'security savi on'),
  },
  {
    modes: ['config'],
    words: ['no', 'ip', 'verify', 'source'],
    about: 'wyłącza SAVI',
    for: SWITCH,
    pack: 'security',
    run: (x) => sim(x, 'security savi off'),
  },
  {
    modes: ['config'],
    words: ['ipv6', 'nd', 'raguard'],
    about: 'RA-Guard: ogłoszenia routera IPv6 tylko z portów zaufanych',
    for: SWITCH,
    pack: 'security',
    run: (x) => sim(x, 'security ra-guard on'),
  },
  {
    modes: ['config'],
    words: ['no', 'ipv6', 'nd', 'raguard'],
    about: 'wyłącza RA-Guard',
    for: SWITCH,
    pack: 'security',
    run: (x) => sim(x, 'security ra-guard off'),
  },
  {
    modes: ['config'],
    words: ['ip', 'source', 'binding'],
    args: '<mac> <adres IP> interface <port>',
    about: 'stałe powiązanie adresu IP i MAC z portem (dla SAVI)',
    for: SWITCH,
    pack: 'security',
    run: (x) => {
      const [mac, ip, , port] = x.a;
      return port
        ? sim(x, `security binding add ${mac} ${ip} port ${port}`)
        : need('adresu MAC, IP albo portu', 'ip source binding 02:00:00:00:00:01 192.168.1.10 interface GigabitEthernet0/1');
    },
  },
  {
    modes: ['config'],
    words: ['no', 'ip', 'source', 'binding'],
    args: '<adres IP>',
    about: 'usuwa stałe powiązanie',
    for: SWITCH,
    pack: 'security',
    run: (x) => (x.a[0] ? sim(x, `security binding del ${x.a[0]}`) : need('adresu IP', 'no ip source binding 192.168.1.10')),
  },
  {
    modes: ['config'],
    words: ['username'],
    args: '<login> password <hasło>',
    about: 'konto do logowania 802.1X na portach przełącznika',
    for: SWITCH,
    pack: 'security',
    run: (x) => {
      const pass = x.a[x.a.findIndex((v) => v.toLowerCase() === 'password') + 1];
      return x.a[0] && pass ? sim(x, `security user add ${x.a[0]} ${pass}`) : need('loginu albo hasła', 'username gosc password Wifi2026');
    },
  },
  {
    modes: ['config'],
    words: ['no', 'username'],
    args: '<login>',
    about: 'usuwa konto 802.1X',
    for: SWITCH,
    pack: 'security',
    run: (x) => (x.a[0] ? sim(x, `security user del ${x.a[0]}`) : need('loginu', 'no username gosc')),
  },

  // ----- interfejs -----
  {
    modes: ['if'],
    words: ['ip', 'address'],
    args: '<adres> <maska>',
    about: 'adres IPv4 interfejsu (zastępuje poprzedni); można też pisać 192.168.1.1/24',
    for: ROUTER,
    pack: 'ipv4',
    run: (x) => {
      const [ip, m] = x.a;
      const p = ip?.includes('/') ? Number(ip.split('/')[1]) : ipv4(m) ? maskToPrefix(m) : null;
      const addr = ip?.split('/')[0];
      if (!ipv4(addr) || p === null || Number.isNaN(p)) return need('adresu albo maski', 'ip address 192.168.1.1 255.255.255.0');
      const i = ifaceOf(x);
      if (hasIp(i)) x.c.sim(`ip del ${i.ip}`);
      return sim(x, `ip add ${addr}/${p} dev ${i.name}`, true);
    },
  },
  {
    modes: ['if'],
    words: ['no', 'ip', 'address'],
    about: 'usuwa adres IPv4 interfejsu',
    for: ROUTER,
    pack: 'ipv4',
    run: (x) => {
      const i = ifaceOf(x);
      return hasIp(i) ? sim(x, `ip del ${i.ip}`, true) : [o('Interfejs nie ma adresu IPv4.')];
    },
  },
  {
    modes: ['if'],
    words: ['ipv6', 'address'],
    args: '<adres>/<długość>',
    about: 'dodaje adres IPv6 (link-local fe80:: powstaje sam)',
    for: ROUTER,
    pack: 'ipv6',
    run: (x) =>
      x.a[0]?.includes('/') ? sim(x, `ip add ${x.a[0]} dev ${x.s.iface}`, true) : need('adresu z długością prefiksu', 'ipv6 address 2001:db8:1::1/64'),
  },
  {
    modes: ['if'],
    words: ['no', 'ipv6', 'address'],
    args: '<adres>/<długość>',
    about: 'usuwa adres IPv6',
    for: ROUTER,
    pack: 'ipv6',
    run: (x) => (x.a[0] ? sim(x, `ip del ${x.a[0]}`, true) : need('adresu', 'no ipv6 address 2001:db8:1::1/64')),
  },
  {
    modes: ['if'],
    words: ['shutdown'],
    about: 'wyłącza interfejs (kabel zostaje, ale nic nim nie przechodzi)',
    run: (x) => sim(x, `interface ${x.s.iface} down`, true),
  },
  {
    modes: ['if'],
    words: ['no', 'shutdown'],
    about: 'włącza interfejs; port zablokowany po naruszeniu zostaje też odblokowany',
    run: (x) => {
      const i = ifaceOf(x);
      if (i.errDisabled) x.c.sim(`security port ${i.name} reset`);
      return sim(x, `interface ${i.name} up`, true);
    },
  },
  {
    modes: ['if'],
    words: ['switchport', 'access', 'vlan'],
    args: '<numer>',
    about: 'przypisuje port do VLAN-u',
    for: SWITCH,
    pack: 'vlan',
    run: (x) => (x.a[0] ? sim(x, `interface ${x.s.iface} vlan ${x.a[0]}`, true) : need('numeru VLAN-u', 'switchport access vlan 10')),
  },
  {
    modes: ['if'],
    words: ['no', 'switchport', 'access', 'vlan'],
    about: 'port wraca do VLAN-u 1',
    for: SWITCH,
    pack: 'vlan',
    run: (x) => sim(x, `interface ${x.s.iface} vlan 1`, true),
  },
  {
    modes: ['if'],
    words: ['switchport', 'mode', 'access'],
    about: 'port dostępowy: należy do jednego VLAN-u, ramki bez znacznika',
    for: SWITCH,
    pack: 'vlan',
    run: (x) => sim(x, `interface ${x.s.iface} mode access`, true),
  },
  {
    modes: ['if'],
    words: ['switchport', 'mode', 'trunk'],
    about: 'port trunk 802.1Q: jeden kabel niesie wiele VLAN-ów, ramki dostają znacznik z numerem VLAN-u',
    for: SWITCH,
    pack: 'vlan',
    run: (x) => sim(x, `interface ${x.s.iface} mode trunk`, true),
  },
  {
    modes: ['if'],
    words: ['switchport', 'trunk', 'allowed', 'vlan'],
    args: '<lista> | add <lista> | remove <lista> | all | none',
    about: 'które VLAN-y przechodzą przez trunk, np. 10,20,30-32',
    for: SWITCH,
    pack: 'vlan',
    run: (x) => (x.a.length ? sim(x, `interface ${x.s.iface} allowed ${x.a.join(' ')}`, true) : need('listy VLAN-ów', 'switchport trunk allowed vlan 10,20')),
  },
  {
    modes: ['if'],
    words: ['no', 'switchport', 'trunk', 'allowed', 'vlan'],
    about: 'trunk znowu przepuszcza wszystkie VLAN-y',
    for: SWITCH,
    pack: 'vlan',
    run: (x) => sim(x, `interface ${x.s.iface} allowed all`, true),
  },
  {
    modes: ['if'],
    words: ['switchport', 'trunk', 'native', 'vlan'],
    args: '<numer>',
    about: 'VLAN natywny trunku – jego ramki idą bez znacznika (na obu końcach musi być ten sam)',
    for: SWITCH,
    pack: 'vlan',
    run: (x) => (x.a[0] ? sim(x, `interface ${x.s.iface} native ${x.a[0]}`, true) : need('numeru VLAN-u', 'switchport trunk native vlan 99')),
  },
  {
    modes: ['if'],
    words: ['no', 'switchport', 'trunk', 'native', 'vlan'],
    about: 'VLAN natywny wraca do 1',
    for: SWITCH,
    pack: 'vlan',
    run: (x) => sim(x, `interface ${x.s.iface} native 1`, true),
  },
  {
    modes: ['if'],
    words: ['encapsulation', 'dot1q'],
    args: '<numer VLAN-u> [native]',
    about: 'podinterfejs obsługuje ten VLAN: ramki wychodzą ze znacznikiem 802.1Q (native – bez znacznika)',
    for: ROUTER,
    pack: 'vlan',
    run: (x) => {
      if (!ifaceOf(x).parent) return [e('encapsulation działa na podinterfejsie, np. interface g0/1.10'), tip(`interface ${shortIfName(x.s.iface!)}.10`)];
      return x.a[0] ? sim(x, `subif vlan ${x.s.iface} ${x.a.join(' ')}`, true) : need('numeru VLAN-u', 'encapsulation dot1Q 10');
    },
  },
  {
    modes: ['config'],
    words: ['no', 'interface'],
    args: '<podinterfejs>',
    about: 'usuwa podinterfejs routera (np. g0/1.10)',
    for: ROUTER,
    pack: 'vlan',
    run: (x) => {
      const i = findIfaceByName(x.d, x.a.join(''));
      if (!i?.parent) return [e('usunąć można tylko podinterfejs, np. no interface g0/1.10')];
      return sim(x, `subif del ${i.name}`);
    },
  },
  {
    modes: ['if'],
    words: ['ip', 'access-group'],
    args: '<lista> in | out',
    about: 'przypina listę ACL do interfejsu: in – pakiety wchodzące, out – wychodzące',
    for: ROUTER,
    pack: 'acl',
    run: (x) => (x.a[0] && x.a[1] ? sim(x, `acl apply ${x.s.iface} ${x.a[0]} ${x.a[1]}`) : need('nazwy listy i kierunku', 'ip access-group 101 in')),
  },
  {
    modes: ['if'],
    words: ['no', 'ip', 'access-group'],
    args: '[<lista>] in | out',
    about: 'odpina listę ACL od interfejsu',
    for: ROUTER,
    pack: 'acl',
    run: (x) => {
      const dir = x.a[x.a.length - 1];
      return dir ? sim(x, `acl unapply ${x.s.iface} ${dir}`) : need('kierunku', 'no ip access-group 101 in');
    },
  },
  {
    modes: ['if'],
    words: ['description'],
    args: '<tekst>',
    about: 'opis portu, np. „do sali 12” – widać go w show interfaces status i w konfiguracji',
    run: (x) => (x.a.length ? sim(x, `interface ${x.s.iface} description ${x.a.join(' ')}`, true) : need('tekstu opisu', 'description do sali 12')),
  },
  {
    modes: ['if'],
    words: ['no', 'description'],
    about: 'usuwa opis portu',
    run: (x) => sim(x, `interface ${x.s.iface} description`, true),
  },
  {
    modes: ['if'],
    words: ['switchport', 'port-security'],
    about: 'włącza limit adresów MAC na porcie – domyślnie 1 adres, po przekroczeniu port się wyłącza',
    for: SWITCH,
    pack: 'security',
    run: (x) => {
      const i = ifaceOf(x);
      return i.maxMac ? [] : sim(x, `security port ${i.name} max-mac 1 action shutdown`, true);
    },
  },
  {
    modes: ['if'],
    words: ['switchport', 'port-security', 'violation'],
    args: 'shutdown | restrict | protect',
    about: 'co zrobić po przekroczeniu limitu: shutdown – wyłącz port; restrict i protect – odrzucaj ramki obcych adresów (w symulatorze działają tak samo)',
    for: SWITCH,
    pack: 'security',
    run: (x) => {
      const k = x.a[0]?.toLowerCase() ?? '';
      const v = ['shutdown', 'restrict', 'protect'].find((w) => k && w.startsWith(k));
      if (!v) return need('reakcji na naruszenie', 'switchport port-security violation shutdown');
      const i = ifaceOf(x);
      return sim(x, `security port ${i.name} max-mac ${i.maxMac ?? 1} action ${v === 'shutdown' ? 'shutdown' : 'drop'}`, true);
    },
  },
  {
    modes: ['if'],
    words: ['ip', 'helper-address'],
    args: '<adres serwera DHCP>',
    about: 'przekaźnik DHCP: zapytania klientów z tej sieci router wysyła do serwera w innej sieci',
    for: ROUTER,
    pack: 'dhcp',
    run: (x) => (x.a[0] ? sim(x, `dhcp-relay set dev ${x.s.iface} server ${x.a[0]}`, true) : need('adresu serwera', 'ip helper-address 10.0.10.10')),
  },
  {
    modes: ['if'],
    words: ['no', 'ip', 'helper-address'],
    about: 'wyłącza przekaźnik DHCP na interfejsie',
    for: ROUTER,
    pack: 'dhcp',
    run: (x) => sim(x, `dhcp-relay del dev ${x.s.iface}`, true),
  },
  {
    modes: ['if'],
    words: ['ip', 'nat', 'inside'],
    about: 'interfejs od strony sieci wewnętrznej (prywatnej)',
    for: ROUTER,
    pack: 'nat',
    run: (x) => sim(x, `nat inside ${x.s.iface}`, true),
  },
  {
    modes: ['if'],
    words: ['ip', 'nat', 'outside'],
    about: 'interfejs od strony sieci zewnętrznej (publicznej)',
    for: ROUTER,
    pack: 'nat',
    run: (x) => sim(x, `nat outside ${x.s.iface}`, true),
  },
  {
    modes: ['if'],
    words: ['no', 'ip', 'nat', 'inside'],
    about: 'zdejmuje oznaczenie inside',
    for: ROUTER,
    pack: 'nat',
    run: (x) => sim(x, `nat del inside ${x.s.iface}`, true),
  },
  {
    modes: ['if'],
    words: ['no', 'ip', 'nat', 'outside'],
    about: 'zdejmuje oznaczenie outside',
    for: ROUTER,
    pack: 'nat',
    run: (x) => sim(x, `nat del outside ${x.s.iface}`, true),
  },
  {
    modes: ['if'],
    words: ['ip', 'ospf', 'cost'],
    args: '<koszt>',
    about: 'koszt OSPF interfejsu (domyślnie 10) – OSPF wybiera ścieżkę o najmniejszej sumie kosztów',
    for: ROUTER,
    pack: 'routing',
    run: (x) => (x.a[0] ? sim(x, `ospf cost ${x.s.iface} ${x.a[0]}`, true) : need('kosztu', 'ip ospf cost 50')),
  },
  {
    modes: ['if'],
    words: ['ip', 'dhcp', 'snooping', 'trust'],
    about: 'port zaufany: wolno przez niego odpowiadać jako serwer DHCP i wysyłać ogłoszenia routera',
    for: SWITCH,
    pack: 'security',
    run: (x) => sim(x, `security port ${x.s.iface} trusted`, true),
  },
  {
    modes: ['if'],
    words: ['no', 'ip', 'dhcp', 'snooping', 'trust'],
    about: 'port znowu niezaufany',
    for: SWITCH,
    pack: 'security',
    run: (x) => sim(x, `security port ${x.s.iface} untrusted`, true),
  },
  {
    modes: ['if'],
    words: ['switchport', 'port-security', 'maximum'],
    args: '<n> [violation drop | shutdown]',
    about: 'limit adresów MAC na porcie; po przekroczeniu ramki są odrzucane albo port się wyłącza',
    for: SWITCH,
    pack: 'security',
    run: (x) => {
      if (!x.a[0]) return need('liczby adresów', 'switchport port-security maximum 1 violation shutdown');
      const v = x.a[1]?.toLowerCase() === 'violation' && x.a[2] ? ` action ${x.a[2].toLowerCase()}` : '';
      return sim(x, `security port ${x.s.iface} max-mac ${x.a[0]}${v}`, true);
    },
  },
  {
    modes: ['if'],
    words: ['no', 'switchport', 'port-security'],
    about: 'zdejmuje limit adresów MAC',
    for: SWITCH,
    pack: 'security',
    run: (x) => sim(x, `security port ${x.s.iface} max-mac off`, true),
  },
  {
    modes: ['if'],
    words: ['dot1x', 'port-control', 'auto'],
    about: 'port przepuszcza ruch dopiero po zalogowaniu 802.1X',
    for: SWITCH,
    pack: 'security',
    run: (x) => sim(x, `security port ${x.s.iface} dot1x on`, true),
  },
  {
    modes: ['if'],
    words: ['no', 'dot1x', 'port-control'],
    about: 'wyłącza 802.1X na porcie',
    for: SWITCH,
    pack: 'security',
    run: (x) => sim(x, `security port ${x.s.iface} dot1x off`, true),
  },
  {
    modes: ['if'],
    words: ['loss'],
    args: '<0–100>',
    about: 'polecenie symulatora: procent ramek gubionych na kablu tego interfejsu',
    pack: 'transport',
    run: (x) => (x.a[0] ? sim(x, `interface ${x.s.iface} loss ${x.a[0]}`, true) : need('procentu', 'loss 20')),
  },

  // ----- RIP i OSPF -----
  {
    modes: ['rip'],
    for: ROUTER,
    pack: 'routing',
    words: ['network'],
    args: '<sieć> [<maska>]',
    about: 'RIP działa na interfejsach z adresem z tej sieci; bez maski – maska klasowa (A /8, B /16, C /24)',
    run: (x) => {
      const n = netArg(x.a, 0) ?? (ipv4(x.a[0]) ? { net: `${networkOf(x.a[0], classful(x.a[0]))}/${classful(x.a[0])}`, used: 1 } : null);
      return n ? sim(x, `rip network ${n.net}`) : need('sieci', 'network 10.0.0.0');
    },
  },
  {
    modes: ['rip'],
    for: ROUTER,
    pack: 'routing',
    words: ['no', 'network'],
    args: '<sieć> [<maska>]',
    about: 'wyłącza RIP dla sieci',
    run: (x) => {
      const n = netArg(x.a, 0) ?? (ipv4(x.a[0]) ? { net: `${networkOf(x.a[0], classful(x.a[0]))}/${classful(x.a[0])}`, used: 1 } : null);
      return n ? sim(x, `rip network del ${n.net}`) : need('sieci', 'no network 10.0.0.0');
    },
  },
  {
    modes: ['rip'],
    for: ROUTER,
    pack: 'routing',
    words: ['version'],
    args: '2',
    about: 'symulator zna tylko RIP w wersji 2 – to tylko potwierdzenie',
    run: () => [],
  },
  {
    modes: ['ospf'],
    for: ROUTER,
    pack: 'routing',
    words: ['network'],
    args: '<sieć> <maska odwrotna> area <nr>',
    about: 'OSPF na interfejsach z adresem z tej sieci; maska odwrotna 0.0.0.255 to /24',
    run: (x) => {
      const [net, w, , area] = x.a;
      const p = w ? wildcardPrefix(w) : null;
      if (!ipv4(net) || p === null || !area) return need('sieci, maski odwrotnej albo obszaru', 'network 10.0.0.0 0.255.255.255 area 0');
      return sim(x, `ospf network ${networkOf(net, p)}/${p} area ${area}`);
    },
  },
  {
    modes: ['ospf'],
    for: ROUTER,
    pack: 'routing',
    words: ['no', 'network'],
    args: '<sieć> <maska odwrotna> [area <nr>]',
    about: 'wyłącza OSPF dla sieci',
    run: (x) => {
      const p = x.a[1] ? wildcardPrefix(x.a[1]) : null;
      return ipv4(x.a[0]) && p !== null
        ? sim(x, `ospf network del ${networkOf(x.a[0], p)}/${p}`)
        : need('sieci i maski odwrotnej', 'no network 10.0.0.0 0.255.255.255');
    },
  },
  {
    modes: ['ospf'],
    for: ROUTER,
    pack: 'routing',
    words: ['router-id'],
    args: '<adres>',
    about: 'identyfikator routera OSPF (bez niego – najwyższy adres interfejsu)',
    run: (x) => (x.a[0] ? sim(x, `ospf router-id ${x.a[0]}`) : need('identyfikatora', 'router-id 1.1.1.1')),
  },

  // ----- pula DHCP -----
  {
    modes: ['dhcp'],
    for: ROUTER,
    pack: 'dhcp',
    words: ['network'],
    args: '<sieć> <maska>',
    about: 'sieć, z której pula wydaje adresy',
    run: (x) => {
      const n = netArg(x.a, 0);
      if (!n) return need('sieci i maski', 'network 192.168.10.0 255.255.255.0');
      x.s.pool!.net = n.net;
      return applyPool(x);
    },
  },
  {
    modes: ['dhcp'],
    for: ROUTER,
    pack: 'dhcp',
    words: ['default-router'],
    args: '<adres bramy>',
    about: 'brama domyślna przekazywana klientom',
    run: (x) => (ipv4(x.a[0]) ? ((x.s.pool!.gw = x.a[0]), applyPool(x)) : need('adresu bramy', 'default-router 192.168.10.1')),
  },
  {
    modes: ['dhcp'],
    for: ROUTER,
    pack: 'dhcp',
    words: ['dns-server'],
    args: '<adres>',
    about: 'serwer DNS przekazywany klientom',
    run: (x) => (ipv4(x.a[0]) ? ((x.s.pool!.dns = x.a[0]), applyPool(x)) : need('adresu serwera DNS', 'dns-server 192.168.10.10')),
  },
  {
    modes: ['dhcp'],
    for: ROUTER,
    pack: 'dhcp',
    words: ['range'],
    args: '<pierwszy adres> <ostatni adres>',
    about: 'zawęża wydawane adresy do zakresu (dodatek symulatora; bez niego pula obejmuje całą sieć minus ip dhcp excluded-address)',
    run: (x) =>
      ipv4(x.a[0]) && ipv4(x.a[1])
        ? ((x.s.pool!.from = x.a[0]), (x.s.pool!.to = x.a[1]), applyPool(x))
        : need('zakresu adresów', 'range 192.168.10.100 192.168.10.150'),
  },

  // ----- VLAN -----
  {
    modes: ['vlan'],
    for: SWITCH,
    pack: 'vlan',
    words: ['name'],
    args: '<nazwa>',
    about: 'nazwa VLAN-u',
    run: (x) => (x.a[0] ? sim(x, `vlan add ${x.s.vlan} name ${x.a[0]}`, true) : need('nazwy', 'name BIURO')),
  },
];

/** show access-lists: wszystkie listy albo jedna */
function aclLines(x: X, name?: string): CliLine[] {
  const lines = sim(x, 'show acl');
  if (!name) return lines;
  const out: CliLine[] = [];
  let on = false;
  for (const l of lines) {
    if (/^Lista /.test(l.text)) on = l.text.split(' ')[2] === name;
    if (on) out.push(l);
  }
  return out.length ? out : [e(`nie ma listy „${name}”`)];
}

/** „g0/1 - 4, g0/6” → [GigabitEthernet0/1 … 0/4, GigabitEthernet0/6]; błąd jako tekst */
function parseRange(d: Device, spec: string): string[] | string {
  if (!spec) return 'podaj interfejsy, np. g0/1 - 4';
  const out: string[] = [];
  for (const part of spec.toLowerCase().replace(/\s+/g, '').split(',').filter(Boolean)) {
    const m = /^([a-z]*)(?:(\d+)\/)?(\d+)(?:-(?:[a-z]*)(?:\d+\/)?(\d+))?$/.exec(part);
    if (!m) return `nie rozumiem zakresu „${part}”`;
    const first = findIfaceByName(d, `${m[1]}${m[2] ?? '0'}/${m[3]}`);
    const kind = first && ifaceKind(first.name);
    if (!first || !kind) return `urządzenie nie ma interfejsu „${part.split('-')[0]}”`;
    const [from, to] = [kind.port, Number(m[4] ?? m[3])];
    if (to < from) return `zakres „${part}” jest odwrócony`;
    const long = IFACE_KINDS.find((k) => k.id === kind.kind)!.long;
    for (let n = from; n <= to; n++) {
      const name = `${long}${kind.slot}/${n}`;
      if (!getIfaceExact(d, name)) return `urządzenie nie ma interfejsu „${shortIfName(name)}”`;
      if (!out.includes(name)) out.push(name);
    }
  }
  return out;
}

const getIfaceExact = (d: Device, name: string) => d.ifaces.find((f) => f.name === name);

/** tabela powiązań IP ↔ MAC ↔ port */
function bindings(x: X, keep: (b: Device['bindings'][number]) => boolean): CliLine[] {
  const rows = x.d.bindings.filter(keep);
  if (!rows.length) return [o('(brak powiązań)')];
  return table(
    ['Adres MAC', 'Adres IP', 'VLAN', 'Port', 'Źródło'],
    rows.map((b) => [b.mac, b.ip, String(b.vlan), b.port, b.origin === 'dhcp' ? 'DHCP' : 'ręcznie']),
  );
}

// ---------- dopasowanie polecenia ----------

const avail = (d: Device, x: OsCtx, c: Cmd) => {
  if (c.for && !c.for.includes(d.type)) return false;
  if (!c.pack) return true;
  return (Array.isArray(c.pack) ? c.pack : [c.pack]).some((p) => x.packs[p]);
};

const pre = (tok: string, word: string) => word.startsWith(tok.toLowerCase());

type Match = { cmd: Cmd } | { error: CliLine[]; incomplete?: boolean; depth?: number };

/** polecenia, których kolejne słowa zaczynają się od podanych; słowo wpisane w całości wygrywa z dłuższym („ip” ≠ „ipv6”) */
function byPrefix(cmds: Cmd[], toks: string[]): Cmd[] {
  let cand = cmds.filter((c) => c.words.length >= toks.length && toks.every((t, i) => pre(t, c.words[i])));
  toks.forEach((t, i) => {
    const exact = cand.filter((c) => c.words[i] === t.toLowerCase());
    if (exact.length) cand = exact;
  });
  return cand;
}

/** polecenia pasujące do wpisanego wiersza (słowa polecenia + dowolne argumenty) */
function hitsFor(cmds: Cmd[], tk: string[]): Cmd[] {
  let cand = cmds.filter((c) => tk.length >= c.words.length && c.words.every((w, i) => pre(tk[i], w)));
  for (let i = 0; i < tk.length; i++) {
    const exact = cand.filter((c) => i < c.words.length && c.words[i] === tk[i].toLowerCase());
    if (exact.length) cand = cand.filter((c) => i >= c.words.length || exact.includes(c));
  }
  return cand;
}

function match(cmds: Cmd[], tk: string[], mode: SlupkiMode): Match {
  const hits = hitsFor(cmds, tk);
  if (hits.length) {
    const longest = Math.max(...hits.map((c) => c.words.length));
    const top = hits.filter((c) => c.words.length === longest);
    if (top.length === 1) return { cmd: top[0] };
    const k = top[0].words.findIndex((_, i) => new Set(top.map((c) => c.words[i])).size > 1);
    const opts = [...new Set(top.map((c) => c.words[k]))];
    return { error: [e(`„${tk[k]}” pasuje do kilku słów: ${opts.join(', ')}`), tip('dopisz kolejne litery')] };
  }
  // słowo po słowie: gdzie wpis przestaje pasować – nieznane słowo, niejednoznaczny skrót albo brak dalszej części
  let cand = cmds;
  for (let k = 0; ; k++) {
    const words = [...new Set(cand.filter((c) => c.words.length > k).map((c) => c.words[k]))];
    const head = tk.slice(0, k).join(' ');
    if (k >= tk.length) return { error: [e(`polecenie „${head}” jest niepełne`), tip(`dalej: ${words.join(' | ')}`)], incomplete: true };
    const t = tk[k].toLowerCase();
    const m = words.includes(t) ? [t] : words.filter((w) => w.startsWith(t));
    if (m.length > 1) return { error: [e(`„${tk[k]}” pasuje do kilku słów: ${m.join(', ')}`), tip('dopisz kolejne litery')], depth: k };
    if (!m.length) {
      if (k === 0) return { error: [e(`nie znam polecenia „${tk[0]}” w trybie ${MODE_NAME[mode]}`), ...didYouMean(tk[0], words)], depth: 0 };
      const dym = didYouMean(tk[k], words);
      return { error: [e(`po „${head}” nie znam słowa „${tk[k]}”`), ...(dym.length ? dym : [tip(`dalej: ${words.join(' | ')}`)])], depth: k };
    }
    cand = cand.filter((c) => c.words[k] === m[0]);
  }
}

/** czy polecenie istnieje w innym trybie – wtedy podpowiedź, jak tam przejść */
function otherMode(cmds: Cmd[], tk: string[], mode: SlupkiMode, depth: number): CliLine[] {
  const c = hitsFor(
    cmds.filter((x) => !x.modes.includes(mode)),
    tk,
  )[0];
  // polecenie innego trybu musi pasować dalej niż to, co pasuje w bieżącym trybie („sh ip xyz” to nie „shutdown”)
  if (!c || c.words.length <= depth) return [];
  const target = c.modes.includes('priv') && mode === 'user' ? 'priv' : c.modes[0];
  return [e(`„${c.words.join(' ')}” działa w trybie ${MODE_NAME[target]}`), tip(HOW_TO[target])];
}

// ---------- pomoc ----------

const syntaxOf = (c: Cmd) => [...c.words, ...(c.args ? [c.args] : [])].join(' ');

function helpLines(cmds: Cmd[], mode: SlupkiMode, topic: string[]): CliLine[] {
  const list = byPrefix(
    cmds.filter((c) => c.modes.includes(mode)),
    topic,
  );
  if (!list.length) return [e(`w trybie ${MODE_NAME[mode]} nie ma polecenia „${topic.join(' ')}”`)];
  const w = Math.min(44, Math.max(...list.map((c) => syntaxOf(c).length)) + 2);
  const rows = list.flatMap((c) => {
    const s = syntaxOf(c);
    return s.length + 2 > w ? [o(`  ${s}`), o(`  ${' '.repeat(w)}- ${c.about}`)] : [o(`  ${s.padEnd(w)}- ${c.about}`)];
  });
  return [
    o(`Polecenia w trybie ${MODE_NAME[mode]}. Słowa można skracać (conf t, sh ip ro), a „do <polecenie>” uruchamia podgląd z trybu konfiguracji.`),
    o(''),
    ...rows,
  ];
}

// ---------- bieżąca konfiguracja w składni Słupków ----------

function runningConfig(x: X): string[] {
  const { d } = x;
  const p = x.c.packs;
  const c: string[] = ['! bieżąca konfiguracja', `hostname ${d.name}`, '!'];
  if (d.type === 'switch' && p.vlan) for (const v of d.vlans) if (v.id !== 1) c.push(`vlan ${v.id}`, ` name ${v.name}`, '!');
  if (d.type === 'switch' && p.security) {
    if (d.security.dhcpGuard) c.push('ip dhcp snooping');
    if (d.security.savi) c.push('ip verify source');
    if (d.security.raGuard) c.push('ipv6 nd raguard');
    for (const b of d.bindings) if (b.origin === 'static') c.push(`ip source binding ${b.mac} ${b.ip} interface ${b.port}`);
    for (const u of d.security.users) c.push(`username ${u.name} password ${u.pass}`);
  }
  if (d.type === 'router' && p.dhcp) for (const r of d.dhcpExcluded ?? []) c.push(`ip dhcp excluded-address ${r.from}${r.to !== r.from ? ` ${r.to}` : ''}`);
  if (d.type === 'router' && p.transition)
    for (const i of d.ifaces) if (i.tunnel) c.push(`tunnel ${i.name} mode ${i.tunnel.mode} source ${i.tunnel.local} destination ${i.tunnel.remote}`);
  for (const i of d.ifaces) {
    c.push(`interface ${i.name}`);
    if (i.desc) c.push(` description ${i.desc}`);
    if (d.type === 'router') {
      if (i.parent && i.dot1q) c.push(` encapsulation dot1Q ${i.dot1q}${i.nativeVlan ? ' native' : ''}`);
      if (p.ipv4 && hasIp(i)) c.push(` ip address ${i.ip} ${i.mask}`);
      if (p.acl && i.aclIn) c.push(` ip access-group ${i.aclIn} in`);
      if (p.acl && i.aclOut) c.push(` ip access-group ${i.aclOut} out`);
      if (p.ipv6) for (const a of i.ip6.filter((y) => y.origin === 'static')) c.push(` ipv6 address ${a.addr}/${a.prefix}`);
      if (p.dhcp && i.relay) c.push(` ip helper-address ${i.relay}`);
      if (p.nat && d.nat.inside.includes(i.name)) c.push(' ip nat inside');
      if (p.nat && d.nat.outside.includes(i.name)) c.push(' ip nat outside');
      if (p.routing && d.ospf?.costs[i.name]) c.push(` ip ospf cost ${d.ospf.costs[i.name]}`);
    } else {
      if (p.vlan && i.mode === 'trunk') {
        c.push(' switchport mode trunk');
        if (i.native) c.push(` switchport trunk native vlan ${i.native}`);
        if (i.allowed) c.push(` switchport trunk allowed vlan ${i.allowed.length ? vlanList(i.allowed) : 'none'}`);
      } else if (p.vlan && i.vlan !== 1) c.push(` switchport access vlan ${i.vlan}`);
      if (p.security) {
        if (i.trusted) c.push(' ip dhcp snooping trust');
        if (i.maxMac) c.push(` switchport port-security maximum ${i.maxMac} violation ${i.onViolation ?? 'drop'}`);
        if (i.dot1x) c.push(' dot1x port-control auto');
      }
    }
    const loss = p.transport ? x.c.net.links.find((l) => l.a.dev === d.id && l.a.iface === i.name)?.loss : 0;
    if (loss) c.push(` loss ${loss}`);
    c.push(i.up || i.errDisabled ? ' no shutdown' : ' shutdown', '!');
  }
  if (d.type !== 'router') return [...c, 'end'];
  if (p.routing && d.rip?.networks.length)
    c.push('router rip', ' version 2', ...d.rip.networks.map((n) => ` network ${n.network} ${prefixToMask(n.prefix)}`), '!');
  if (p.routing && d.ospf?.networks.length) {
    c.push('router ospf 1');
    if (d.ospf.rid) c.push(` router-id ${d.ospf.rid}`);
    for (const n of d.ospf.networks) c.push(` network ${n.network} ${wildcard(n.prefix)} area ${n.area}`);
    c.push('!');
  }
  if (p.dhcp)
    for (const q of d.pools)
      c.push(
        `ip dhcp pool ${q.name}`,
        ` network ${q.network} ${q.mask}`,
        ` default-router ${q.gateway}`,
        ...(q.dns ? [` dns-server ${q.dns}`] : []),
        ` range ${q.start} ${q.end}`,
        '!',
      );
  if (p.acl)
    for (const l of d.acls ?? []) {
      if (numberedKind(l.name)) c.push(...l.entries.map((y) => `access-list ${l.name} ${formatEntry(y)}`), '!');
      else c.push(`ip access-list ${l.extended ? 'extended' : 'standard'} ${l.name}`, ...l.entries.map((y) => ` ${formatEntry(y)}`), '!');
    }
  if (p.nat) {
    for (const s of d.nat.statics) c.push(`ip nat inside source static ${s.local} ${s.global}`);
    for (const q of d.nat.pools) c.push(`ip nat pool ${q.name} ${q.from} ${q.to}`);
    for (const r of d.nat.rules)
      c.push(
        `ip nat inside source network ${r.network} ${prefixToMask(r.prefix)} ${r.iface ? `interface ${r.iface}` : `pool ${r.pool}`}${r.overload ? ' overload' : ''}`,
      );
  }
  for (const r of d.routes) {
    if (fam(r.nextHop) === 4 && p.ipv4) c.push(`ip route ${r.network} ${prefixToMask(r.prefix)} ${r.nextHop}`);
    if (fam(r.nextHop) === 6 && p.ipv6) c.push(`ipv6 route ${r.network}/${r.prefix} ${r.nextHop}`);
  }
  if (p.transition && d.nat64) c.push(`nat64 prefix ${d.nat64.prefix}/${d.nat64.len} pool ${d.nat64.pool}`);
  return [...c, 'end'];
}

const wildcard = (p: number) => intToIp(~(ipToInt(prefixToMask(p)) ?? 0) >>> 0);

// ---------- wejście ----------

export function runSlupki(c: OsCtx): CliResult {
  const d = c.d;
  const s = st(d);
  let tk = c.line.trim().split(/\s+/).filter(Boolean);
  if (!tk.length) return { lines: [] };
  const cmds = CMDS.filter((x) => avail(d, c, x));
  if (tk[0] === 'clear' && tk.length === 1) return { lines: [], clear: true };

  // „?” na końcu albo help – lista poleceń trybu (ewentualnie zawężona do początku polecenia)
  if (tk[0].toLowerCase() === 'help' || tk[tk.length - 1] === '?') {
    const topic = tk[0].toLowerCase() === 'help' ? tk.slice(1) : tk.slice(0, -1);
    return withHelp(res('slupki', helpLines(cmds, s.mode, topic)), false);
  }

  // „do show …” w trybach konfiguracji – podgląd bez wychodzenia z konfiguracji
  let mode = s.mode;
  if (tk[0].toLowerCase() === 'do' && mode !== 'user' && mode !== 'priv') {
    tk = tk.slice(1);
    mode = 'priv';
  }
  const inMode = cmds.filter((x) => x.modes.includes(mode));
  let m = match(inMode, tk, mode);
  // w podtrybie konfiguracji (interfejs, pula DHCP, lista ACL…) polecenie trybu (config) też działa –
  // jak na prawdziwym urządzeniu: terminal sam wraca do (config) i wykonuje polecenie
  if ('error' in m && mode === s.mode && mode !== 'user' && mode !== 'priv' && mode !== 'config') {
    const g = match(
      cmds.filter((x) => x.modes.includes('config')),
      tk,
      'config',
    );
    if (!('error' in g)) {
      s.mode = mode = 'config';
      s.iface = s.pool = s.vlan = s.range = s.acl = undefined;
      m = g;
    }
  }
  if ('error' in m) {
    // polecenie z innego trybu – chyba że wpis jest tylko niedokończonym poleceniem tego trybu
    const other = m.incomplete ? [] : otherMode(cmds, tk, mode, m.depth ?? 0);
    return withHelp(res('slupki', other.length ? other : m.error), true);
  }
  const x: X = { c, d, s, a: tk.slice(m.cmd.words.length) };
  const lines =
    s.mode === 'if' && s.range && mode === 'if' && m.cmd.modes.includes('if') && !LEAVE.has(m.cmd.words[0]) ? onRange(m.cmd, x, s.range) : m.cmd.run(x);
  // przejście między trybami wykonane z „do” nie zmienia trybu konfiguracji
  if (mode !== s.mode && (x.s.mode === 'user' || x.s.mode === 'priv')) x.s.mode = s.mode;
  // polecenia bez wyniku (zmiana trybu, ustawienie) – jak na prawdziwym urządzeniu: cisza
  if (!lines.length) return { lines: [] };
  return withHelp(
    res('slupki', lines),
    lines.some((l) => l.kind === 'err'),
  );
}

/** polecenia, które zmieniają tryb – na zakresie portów wykonuje się je raz */
const LEAVE = new Set(['exit', 'end', 'interface']);

/** polecenie trybu interfejsu na każdym porcie zakresu; błąd poprzedzony nazwą portu */
function onRange(cmd: Cmd, x: X, range: string[]): CliLine[] {
  const out: CliLine[] = [];
  for (const name of range) {
    x.s.iface = name;
    for (const l of cmd.run(x))
      if (!out.some((y) => y.text === l.text)) out.push(l.kind === 'err' ? { ...l, text: `błąd: ${name}: ${l.text.replace(/^błąd: /, '')}` } : l);
    if (out.some((l) => l.kind === 'err')) break;
  }
  x.s.iface = range[0];
  return out;
}

function withHelp(r: CliResult, err: boolean): CliResult {
  return err ? { ...r, lines: [...r.lines, o(''), tip('pomoc: ? albo help')] } : r;
}

/** uzupełnianie klawiszem Tab: słowa poleceń pasujące do wpisanego początku */
export function slupkiComplete(d: Device, packs: OsCtx['packs'], line: string): { line: string; options: string[] } {
  const s = st(d);
  const endsSpace = /\s$/.test(line) || !line;
  let tk = line.trim().split(/\s+/).filter(Boolean);
  const lead = tk[0]?.toLowerCase() === 'do' && s.mode !== 'user' && s.mode !== 'priv' ? 'do ' : '';
  if (lead) tk = tk.slice(1);
  const mode = lead ? 'priv' : s.mode;
  const cur = endsSpace ? '' : (tk[tk.length - 1] ?? '');
  const before = endsSpace ? tk : tk.slice(0, -1);
  const cmds = byPrefix(
    CMDS.filter((c) => c.modes.includes(mode) && avail(d, { packs } as OsCtx, c)),
    before,
  );
  const words = [...new Set(cmds.map((c) => c.words[before.length]).filter(Boolean))];
  if (mode === 'if' || mode === 'config') {
    if (before.length === 1 && pre(before[0], 'interface')) words.push(...d.ifaces.map((i) => i.name));
  }
  const m = words.filter((w) => w.startsWith(cur.toLowerCase()));
  const head = lead + (before.length ? `${before.map((t, i) => cmds[0]?.words[i] ?? t).join(' ')} ` : '');
  if (m.length === 1) return { line: `${head}${m[0]} `, options: [] };
  if (!m.length) return { line, options: [] };
  let p = m[0];
  for (const w of m) while (!w.startsWith(p)) p = p.slice(0, -1);
  if (p.length > cur.length) return { line: `${head}${p}`, options: [] };
  return { line, options: m };
}

/** opis wszystkich poleceń Słupków dla danego typu urządzenia – dla dokumentacji i panelu pomocy */
export function slupkiDocs(type: DeviceType, packs: OsCtx['packs']) {
  return (
    (Object.keys(MODE_NAME) as SlupkiMode[])
      .map((mode) => ({
        mode,
        name: MODE_NAME[mode],
        prompt: SUFFIX[mode],
        cmds: CMDS.filter((c) => c.modes.includes(mode) && avail({ type } as Device, { packs } as OsCtx, c)).map((c) => ({
          syntax: syntaxOf(c),
          about: c.about,
        })),
      }))
      // tryb jest na tym urządzeniu, jeśli ma własne polecenia (nie tylko wyjście i przejście do interfejsu)
      .filter((m) => m.cmds.some((c) => c.syntax !== 'exit' && c.syntax !== 'end' && !c.syntax.startsWith('interface ')))
  );
}

// ---------- czynność z okna → polecenia Słupków ----------

const CONF = 'configure terminal';

/** maska z zapisu /prefiks: „192.168.1.0/24” → „192.168.1.0 255.255.255.0” */
function netMask(n: string) {
  const [a, p] = n.split('/');
  return fam(a) === 4 && p !== undefined ? `${a} ${prefixToMask(Number(p))}` : n;
}

/**
 * Odpowiednik polecenia symulatora (wysłanego z okna routera lub przełącznika) w składni Słupków – kolejne polecenia
 * rozdzielone „ · ”, od trybu uprzywilejowanego. null – brak odpowiednika, '' – czynność bez polecenia.
 */
export function simToSlupki(d: Device, line: string): string | null {
  const t = line.trim().split(/\s+/);
  const [v, a, b, c] = t;
  const kv = (k: string) => t[t.indexOf(k) + 1];
  const conf = (...x: string[]) => [CONF, ...x].join(' · ');
  const iface = (i: string, ...x: string[]) => conf(`interface ${i}`, ...x);
  switch (v) {
    case 'set':
      return a === 'hostname' ? conf(`hostname ${b}`) : null;
    case 'ports':
      // rodzaj i liczba portów to wyposażenie urządzenia (moduły), a nie polecenie
      return '';
    case 'interface':
      if (b === 'up') return iface(a, 'no shutdown');
      if (b === 'down') return iface(a, 'shutdown');
      if (b === 'vlan') return iface(a, Number(c) === 1 ? 'no switchport access vlan' : `switchport access vlan ${c}`);
      if (b === 'loss') return iface(a, `loss ${c}`);
      if (b === 'description') return iface(a, t.length > 3 ? `description ${t.slice(3).join(' ')}` : 'no description');
      return null;
    case 'ip': {
      if (a === 'add') {
        const [addr, p] = b.split('/');
        return fam(addr) === 4 ? iface(kv('dev'), `ip address ${addr} ${prefixToMask(Number(p))}`) : iface(kv('dev'), `ipv6 address ${b}`);
      }
      if (a === 'del') {
        const i = d.ifaces.find((x) => x.ip === b || x.ip6.some((y) => y.addr === b.split('/')[0]));
        if (!i) return null;
        const a6 = i.ip6.find((y) => y.addr === b.split('/')[0]);
        return iface(i.name, a6 ? `no ipv6 address ${a6.addr}/${a6.prefix}` : 'no ip address');
      }
      return null;
    }
    case 'route': {
      const dst = b === 'default' ? (fam(kv('via') ?? '') === 6 || t.includes('-6') ? '::/0' : '0.0.0.0/0') : b;
      const six = dst.includes(':');
      if (a === 'add') return conf(six ? `ipv6 route ${dst} ${kv('via')}` : `ip route ${netMask(dst)} ${kv('via')}`);
      if (a === 'del') return conf(six ? `no ipv6 route ${dst}` : `no ip route ${netMask(dst)}`);
      return null;
    }
    case 'dhcp-server': {
      if (a === 'del') return conf(`no ip dhcp pool ${b}`);
      if (a !== 'add') return null;
      const [from, to] = (kv('range') ?? '').split('-');
      return conf(
        `ip dhcp pool ${b}`,
        `network ${netMask(kv('net'))}`,
        `default-router ${kv('gw')}`,
        ...(t.includes('dns') ? [`dns-server ${kv('dns')}`] : []),
        `range ${from} ${to}`,
      );
    }
    case 'dhcp-relay':
      return a === 'set' ? iface(kv('dev'), `ip helper-address ${kv('server')}`) : iface(kv('dev'), 'no ip helper-address');
    case 'vlan':
      if (a === 'del') return conf(`no vlan ${b}`);
      return conf(`vlan ${b}`, ...(t.includes('name') ? [`name ${kv('name')}`] : []));
    case 'arp':
      return 'clear arp-cache';
    case 'neighbors':
      return 'clear ipv6 neighbors';
    case 'mac':
      return 'clear mac address-table';
    case 'ping':
      return `ping ${a}${t.includes('count') ? ` repeat ${kv('count')}` : ''}`;
    case 'trace':
      return `traceroute ${a}`;
    case 'rip':
      if (a === 'network') return b === 'del' ? conf('router rip', `no network ${netMask(c)}`) : conf('router rip', `network ${netMask(b)}`);
      return a === 'disable' ? conf('no router rip') : null;
    case 'ospf': {
      const wild = (n: string) => {
        const [x, p] = n.split('/');
        return `${x} ${wildcard(Number(p))}`;
      };
      if (a === 'network') return b === 'del' ? conf('router ospf 1', `no network ${wild(c)}`) : conf('router ospf 1', `network ${wild(b)} area ${kv('area')}`);
      if (a === 'router-id') return conf('router ospf 1', `router-id ${b}`);
      if (a === 'cost') return iface(b, `ip ospf cost ${c}`);
      return a === 'disable' ? conf('no router ospf 1') : null;
    }
    case 'nat':
      if (a === 'inside' || a === 'outside') return iface(b, `ip nat ${a}`);
      if (a === 'static') return conf(`ip nat inside source static ${b} ${c}`);
      if (a === 'pool') return conf(`ip nat pool ${b} ${c.replace('-', ' ')}`);
      if (a === 'source') return conf(`ip nat inside source network ${netMask(b)} ${t.slice(3).join(' ')}`);
      if (a === 'flush') return 'clear ip nat translation';
      if (a === 'del') {
        if (b === 'inside' || b === 'outside') return iface(c, `no ip nat ${b}`);
        if (b === 'static') return conf(`no ip nat inside source static ${c}`);
        if (b === 'pool') return conf(`no ip nat pool ${c}`);
        if (b === 'source') return conf(`no ip nat inside source network ${netMask(c)}`);
      }
      return null;
    case 'tunnel':
      if (a === 'del') return conf(`no tunnel ${b}`);
      return a === 'add' ? conf(`tunnel ${b} mode ${kv('mode')} source ${kv('local')} destination ${kv('remote')}`) : null;
    case 'nat64':
      if (a === 'enable') return conf(`nat64 prefix ${kv('prefix')} pool ${kv('pool')}`);
      if (a === 'disable') return conf('no nat64');
      return a === 'flush' ? 'clear nat64 translations' : null;
    case 'security': {
      const onOff: Record<string, [string, string]> = {
        'dhcp-guard': ['ip dhcp snooping', 'no ip dhcp snooping'],
        savi: ['ip verify source', 'no ip verify source'],
        'ra-guard': ['ipv6 nd raguard', 'no ipv6 nd raguard'],
      };
      if (onOff[a]) return conf(onOff[a][b === 'on' ? 0 : 1]);
      if (a === 'binding') return b === 'add' ? conf(`ip source binding ${c} ${t[4]} interface ${kv('port')}`) : conf(`no ip source binding ${c}`);
      if (a === 'user') return b === 'add' ? conf(`username ${c} password ${t[4]}`) : conf(`no username ${c}`);
      if (a !== 'port') return null;
      if (c === 'trusted') return iface(b, 'ip dhcp snooping trust');
      if (c === 'untrusted') return iface(b, 'no ip dhcp snooping trust');
      if (c === 'reset') return `clear port-security ${b}`;
      if (c === 'dot1x') return iface(b, t[4] === 'on' ? 'dot1x port-control auto' : 'no dot1x port-control');
      if (c === 'max-mac')
        return t[4] === 'off'
          ? iface(b, 'no switchport port-security')
          : iface(b, `switchport port-security maximum ${t[4]}${t.includes('action') ? ` violation ${kv('action')}` : ''}`);
      return null;
    }
    default:
      return null;
  }
}
