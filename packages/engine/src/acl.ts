// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Listy dostępu (ACL) routera: standardowe (sprawdzają tylko adres źródłowy) i rozszerzone (protokół, źródło,
// cel, porty TCP/UDP, typ ICMP, „established”). Reguły są sprawdzane po kolei, pierwsza pasująca decyduje,
// a na końcu każdej listy stoi niewidoczne „deny any”.
// Uproszczenia symulatora: tylko IPv4; lista na interfejsie nie filtruje DHCP ani komunikatów RIP i OSPF
// (router obsługuje je wcześniej), a odrzucenie pakietu nie wysyła komunikatu ICMP do nadawcy.
import type { IpPacket } from './engine';
import { intToIp, ipToInt } from './model';

export type AclAction = 'permit' | 'deny';
export type AclProto = 'ip' | 'icmp' | 'tcp' | 'udp';

/** adres z maską odwrotną (wildcard); any = 0.0.0.0 255.255.255.255, host = maska 0.0.0.0 */
export interface AclAddr {
  ip: string;
  wild: string;
}

export interface AclPort {
  op: 'eq' | 'neq' | 'lt' | 'gt' | 'range';
  a: number;
  b?: number;
}

export interface AclEntry {
  action: AclAction;
  proto: AclProto;
  src: AclAddr;
  /** tylko w liście rozszerzonej */
  dst?: AclAddr;
  srcPort?: AclPort;
  dstPort?: AclPort;
  /** typ ICMP, np. 8 (echo) */
  icmpType?: number;
  /** TCP z flagą ACK albo RST – odpowiedź w już otwartym połączeniu */
  established?: boolean;
  /** liczba pakietów, które pasowały do reguły */
  hits: number;
}

export interface Acl {
  /** numer (1–99 standardowa, 100–199 rozszerzona) albo nazwa */
  name: string;
  extended: boolean;
  entries: AclEntry[];
}

const ANY: AclAddr = { ip: '0.0.0.0', wild: '255.255.255.255' };

export const PORT_NAMES: Record<string, number> = {
  ftp: 21,
  ssh: 22,
  telnet: 23,
  smtp: 25,
  domain: 53,
  bootps: 67,
  bootpc: 68,
  tftp: 69,
  www: 80,
  pop3: 110,
  ntp: 123,
};

export const ICMP_NAMES: Record<string, number> = { 'echo-reply': 0, unreachable: 3, echo: 8, 'time-exceeded': 11 };

/** czy nazwa oznacza listę standardową: numer 1–99 albo 1300–1999 */
export function numberedKind(name: string): 'standard' | 'extended' | null {
  if (!/^\d+$/.test(name)) return null;
  const n = Number(name);
  if ((n >= 1 && n <= 99) || (n >= 1300 && n <= 1999)) return 'standard';
  if ((n >= 100 && n <= 199) || (n >= 2000 && n <= 2699)) return 'extended';
  return null;
}

const isIp4 = (s: string | undefined) => !!s && ipToInt(s) !== null && /^\d+\.\d+\.\d+\.\d+$/.test(s);

/** adres reguły od pozycji `i`: any | host A | A W; `defaultHost` – w liście standardowej sam adres = host */
function parseAddr(t: string[], i: number, defaultHost: boolean): { addr: AclAddr; used: number } | string {
  const w = t[i]?.toLowerCase();
  if (!w) return 'brakuje adresu (any, host <adres> albo <adres> <maska odwrotna>)';
  if (w === 'any') return { addr: ANY, used: 1 };
  if (w === 'host') return isIp4(t[i + 1]) ? { addr: { ip: t[i + 1], wild: '0.0.0.0' }, used: 2 } : `po „host” podaj adres IPv4`;
  if (!isIp4(t[i])) return `„${t[i]}” to nie adres IPv4 – użyj any, host <adres> albo <adres> <maska odwrotna>`;
  if (isIp4(t[i + 1])) {
    const wild = t[i + 1];
    if (ipToInt(wild)! !== 0 && !/^0*1*$/.test((ipToInt(wild)! >>> 0).toString(2).padStart(32, '0')))
      return `„${wild}” to nie maska odwrotna – np. 0.0.0.255 dla sieci /24`;
    return { addr: { ip: maskIp(t[i], wild), wild }, used: 2 };
  }
  if (defaultHost) return { addr: { ip: t[i], wild: '0.0.0.0' }, used: 1 };
  return `po adresie ${t[i]} podaj maskę odwrotną, np. 0.0.0.255`;
}

/** adres po wyzerowaniu bitów „dowolnych” – tak zapisuje go urządzenie */
function maskIp(ip: string, wild: string) {
  return intToIp((ipToInt(ip)! & ~ipToInt(wild)!) >>> 0);
}

function portNum(s: string | undefined): number | null {
  if (!s) return null;
  const k = s.toLowerCase();
  if (k in PORT_NAMES) return PORT_NAMES[k];
  const n = Number(s);
  return Number.isInteger(n) && n >= 0 && n <= 65535 ? n : null;
}

function parsePort(t: string[], i: number): { port: AclPort; used: number } | string | null {
  const op = t[i]?.toLowerCase();
  if (op !== 'eq' && op !== 'neq' && op !== 'lt' && op !== 'gt' && op !== 'range') return null;
  const a = portNum(t[i + 1]);
  if (a === null) return `po „${op}” podaj numer albo nazwę portu (np. 80, www, domain)`;
  if (op !== 'range') return { port: { op, a }, used: 2 };
  const b = portNum(t[i + 2]);
  if (b === null || b < a) return 'range wymaga dwóch portów: od – do, np. range 20 21';
  return { port: { op, a, b }, used: 3 };
}

/** Reguła z tekstu w składni Słupków: „deny icmp 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255 echo”. */
export function parseEntry(extended: boolean, words: string[]): AclEntry | string {
  const t = words.filter(Boolean);
  const action = t[0]?.toLowerCase();
  if (action !== 'permit' && action !== 'deny') return 'reguła zaczyna się od permit albo deny';
  if (!extended) {
    const s = parseAddr(t, 1, true);
    if (typeof s === 'string') return s;
    if (t.length > 1 + s.used) return `lista standardowa sprawdza tylko adres źródłowy – zbędne „${t.slice(1 + s.used).join(' ')}”`;
    return { action, proto: 'ip', src: s.addr, hits: 0 };
  }
  const proto = t[1]?.toLowerCase();
  if (proto !== 'ip' && proto !== 'icmp' && proto !== 'tcp' && proto !== 'udp') return 'podaj protokół: ip, icmp, tcp albo udp';
  let i = 2;
  const s = parseAddr(t, i, false);
  if (typeof s === 'string') return s;
  i += s.used;
  const ports = proto === 'tcp' || proto === 'udp';
  let srcPort: AclPort | undefined;
  if (ports) {
    const p = parsePort(t, i);
    if (typeof p === 'string') return p;
    if (p) {
      srcPort = p.port;
      i += p.used;
    }
  }
  const d = parseAddr(t, i, false);
  if (typeof d === 'string') return d.replace('brakuje adresu', 'brakuje adresu docelowego');
  i += d.used;
  const e: AclEntry = { action, proto, src: s.addr, dst: d.addr, srcPort, hits: 0 };
  if (ports) {
    const p = parsePort(t, i);
    if (typeof p === 'string') return p;
    if (p) {
      e.dstPort = p.port;
      i += p.used;
    }
  }
  const rest = t.slice(i).map((x) => x.toLowerCase());
  if (rest[0] === 'established' && proto === 'tcp') {
    e.established = true;
    rest.shift();
  } else if (proto === 'icmp' && rest[0] !== undefined) {
    const n = rest[0] in ICMP_NAMES ? ICMP_NAMES[rest[0]] : Number(rest[0]);
    if (!Number.isInteger(n) || n < 0 || n > 255) return `nieznany typ ICMP „${rest[0]}” – np. echo, echo-reply`;
    e.icmpType = n;
    rest.shift();
  }
  if (rest.length) return `nie rozumiem końcówki reguły: „${rest.join(' ')}”`;
  return e;
}

const inAddr = (ip: string, a: AclAddr) => {
  const n = ipToInt(ip);
  return n !== null && ((n ^ ipToInt(a.ip)!) & ~ipToInt(a.wild)!) >>> 0 === 0;
};

function inPort(p: number, r: AclPort | undefined) {
  if (!r) return true;
  if (r.op === 'eq') return p === r.a;
  if (r.op === 'neq') return p !== r.a;
  if (r.op === 'lt') return p < r.a;
  if (r.op === 'gt') return p > r.a;
  return p >= r.a && p <= (r.b ?? r.a);
}

function matches(e: AclEntry, p: IpPacket): boolean {
  if (!inAddr(p.src, e.src)) return false;
  if (e.dst && !inAddr(p.dst, e.dst)) return false;
  if (e.proto === 'ip') return true;
  if (e.proto === 'icmp') return p.proto === 'ICMP' && (e.icmpType === undefined || p.icmp?.type === e.icmpType);
  const l4 = e.proto === 'tcp' ? p.tcp : p.udp;
  if (p.proto !== (e.proto === 'tcp' ? 'TCP' : 'UDP') || !l4) return false;
  if (!inPort(l4.srcPort, e.srcPort) || !inPort(l4.dstPort, e.dstPort)) return false;
  if (e.established && !(p.tcp && (p.tcp.flags.includes('ACK') || p.tcp.flags.includes('RST')))) return false;
  return true;
}

/** Wynik sprawdzenia pakietu: decyzja i numer reguły (null – niewidoczne „deny any” na końcu listy). */
export function checkAcl(acl: Acl, p: IpPacket): { action: AclAction; seq: number | null; text: string } {
  const i = acl.entries.findIndex((e) => matches(e, p));
  if (i < 0) return { action: 'deny', seq: null, text: 'niejawne deny any na końcu listy' };
  const e = acl.entries[i];
  e.hits++;
  return { action: e.action, seq: (i + 1) * 10, text: formatEntry(e) };
}

function fmtAddr(a: AclAddr, std: boolean) {
  if (a.wild === '255.255.255.255') return 'any';
  if (a.wild === '0.0.0.0') return std ? a.ip : `host ${a.ip}`;
  return `${a.ip} ${a.wild}`;
}

const fmtPort = (p: AclPort | undefined) => (p ? ` ${p.op} ${p.a}${p.op === 'range' ? ` ${p.b}` : ''}` : '');

/** reguła w składni Słupków (bez numeru i licznika) */
export function formatEntry(e: AclEntry): string {
  if (!e.dst) return `${e.action} ${fmtAddr(e.src, true)}`;
  const icmp = e.icmpType === undefined ? '' : ` ${Object.keys(ICMP_NAMES).find((k) => ICMP_NAMES[k] === e.icmpType) ?? e.icmpType}`;
  return `${e.action} ${e.proto} ${fmtAddr(e.src, false)}${fmtPort(e.srcPort)} ${fmtAddr(e.dst, false)}${fmtPort(e.dstPort)}${e.established ? ' established' : ''}${icmp}`;
}
