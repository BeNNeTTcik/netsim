// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Tryby systemu komputera: polecenia w stylu Windows i w stylu Linuksa (Debian/Ubuntu).
// Polecenia są wzorowane funkcjonalnie na znanych narzędziach (ipconfig, netsh, route, arp; iproute2, dhclient, resolvectl),
// ale wyniki, etykiety i komunikaty mają własny układ i własne brzmienie. Każde polecenie działa na modelu symulatora:
// zmiany konfiguracji są tłumaczone na polecenia symulatora (callback `sim`), więc obowiązuje ta sama walidacja.
// „Windows” jest znakiem towarowym Microsoft Corporation; symulator nie jest powiązany z firmą Microsoft.

import type { CliLine, CliResult, CmdDoc } from './cli';
import {
  Device,
  Iface,
  Network,
  broadcastOf,
  cidr,
  fam,
  globals6,
  hasIp,
  ifaceStatus,
  isIp,
  linkLocalOf,
  maskToPrefix,
  prefixToMask,
  routingTable,
} from './model';
import { NEED_ROOT, OsCtx, cols, didYouMean, suggest, dotted, e, ifaceArg, mainIf, mediaState, o, plural, res, simLines, tip, tokens, unquote } from './osutil';
import { cwdOf, shortPath } from './linuxfs';
import { LINUX_TOOL_DOCS, LINUX_TOOL_VERBS, TOOL_HINTS, WIN_TOOL_DOCS, linuxPipeline, runLinuxTools, runWindowsTools } from './ostools';

export type { OsCtx } from './osutil';

const HOSTS_T: Device['type'][] = ['pc', 'server'];

/** polecenia trybu Windows – opis do pomocy i uzupełniania (Tab) */
export const WIN_DOCS: CmdDoc[] = [
  {
    verb: 'ipconfig',
    for: HOSTS_T,
    syntax: ['ipconfig', 'ipconfig /all', 'ipconfig /release', 'ipconfig /renew', 'ipconfig /flushdns', 'ipconfig /displaydns'],
    about: [
      'podstawowe informacje dotyczące interfejsów.',
      'dokładne informacje dotyczące interfejsów.',
      'zwolnienie adresu IP przypisanego przez DHCP – efekt: pusta konfiguracja interfejsu.',
      'pobranie adresu IP przy pomocy DHCP.',
      'czyszczenie pamięci podręcznej DNS na komputerze.',
      'wyświetlenie pamięci podręcznej DNS komputera.',
    ],
    text: 'Pokazuje, jak karta sieciowa komputera jest ustawiona, pozwala oddać albo odświeżyć adres z serwera DHCP i zajrzeć do zapamiętanych odpowiedzi DNS.',
    examples: ['ipconfig', 'ipconfig /all', 'ipconfig /renew'],
  },
  {
    verb: 'ping',
    for: HOSTS_T,
    syntax: ['ping <host> [-n <liczba>] [-4 | -6]'],
    about: ['sprawdzenie łączności z hostem; -n ustala, ile razy pytamy (bez -n – 4 razy), -4 / -6 wybiera IPv4 albo IPv6.'],
    text: 'Sprawdza, czy drugi komputer odpowiada: wysyła mu kilka próśb o echo (ICMP) i liczy, ile odpowiedzi wróciło.',
    examples: ['ping 192.168.1.1', 'ping www.szkola.lab -n 2'],
  },
  {
    verb: 'tracert',
    for: HOSTS_T,
    syntax: ['tracert <host> [-4 | -6]'],
    about: ['lista routerów na drodze do hosta.'],
    text: 'Pokazuje, przez które routery idzie pakiet: każda kolejna sonda może przejść o jeden router dalej, a router, na którym się zatrzyma, zgłasza się nadawcy.',
    examples: ['tracert 192.168.2.10'],
  },
  {
    verb: 'nslookup',
    for: HOSTS_T,
    pack: 'dns',
    syntax: ['nslookup <nazwa>', 'nslookup -type=AAAA <nazwa>', 'nslookup -type=MX <nazwa>'],
    about: ['jaki adres IPv4 ma nazwa.', 'jaki adres IPv6 ma nazwa.', 'który serwer odbiera pocztę dla domeny.'],
    text: 'Pyta serwer DNS zapisany w ustawieniach karty, jaki adres ma podana nazwa. Wpisów z pliku hosts nie bierze pod uwagę.',
    examples: ['nslookup www.szkola.lab', 'nslookup -type=AAAA www.szkola.lab'],
  },
  {
    verb: 'arp',
    for: HOSTS_T,
    pack: 'ipv4',
    syntax: ['arp -a', 'arp -d [<adres>]'],
    about: ['podgląd zapamiętanych par IP – MAC.', 'zapomnienie jednej pary (z adresem) albo wszystkich (bez adresu).'],
    text: 'Pokazuje, które adresy IP komputer zdążył już powiązać z adresami MAC sąsiadów, i pozwala tę pamięć wyczyścić – wtedy komputer zapyta sąsiadów od nowa.',
    examples: ['arp -a', 'arp -d'],
  },
  {
    verb: 'route',
    for: HOSTS_T,
    syntax: ['route print', 'route add 0.0.0.0 mask 0.0.0.0 <brama>', 'route delete 0.0.0.0'],
    about: [
      'podgląd, którędy wychodzą pakiety.',
      'wskazanie routera, przez który komputer wychodzi poza swoją sieć.',
      'komputer przestaje wysyłać pakiety poza swoją sieć.',
    ],
    text: 'Pokazuje, dokąd komputer wysyła pakiety: do własnej sieci bezpośrednio, do pozostałych – przez bramę. W symulatorze komputer ma tylko trasę domyślną.',
    examples: ['route print', 'route add 0.0.0.0 mask 0.0.0.0 192.168.1.1'],
  },
  {
    verb: 'netsh',
    for: HOSTS_T,
    syntax: [
      'netsh interface ip set address <if> static <adres> <maska> [<brama>]',
      'netsh interface ip set address <if> dhcp',
      'netsh interface ip set dns <if> static <adres>',
      'netsh interface ip set dns <if> dhcp',
      'netsh interface ipv6 add address <if> <adres IPv6>[/<prefiks>]',
      'netsh interface ipv6 add route ::/0 <if> <brama>',
      'netsh interface ipv6 set interface <if> routerdiscovery=enabled | disabled',
      'netsh interface ipv6 show neighbors',
      'netsh interface ipv6 delete neighbors',
      'netsh interface ip delete address <if> <adres>',
      'netsh interface set interface <if> admin=enabled | admin=disabled',
    ],
    about: [
      'adres, maska i brama wpisane na stałe.',
      'adres przydzieli serwer DHCP.',
      'serwer DNS wpisany na stałe.',
      'serwer DNS poda serwer DHCP.',
      'dodatkowy adres IPv6 (bez prefiksu symulator przyjmie /64).',
      'router, przez który wychodzą pakiety IPv6 poza sieć.',
      'czy karta ma sama zbudować adres IPv6 z ogłoszeń routera (SLAAC).',
      'podgląd sąsiadów IPv6 poznanych przez NDP.',
      'zapomnienie sąsiadów IPv6 – komputer znowu zapyta o ich adresy MAC.',
      'zabranie karcie adresu IPv4.',
      'karta działa albo jest odłączona programowo.',
    ],
    text: 'Zmienia ustawienia karty sieciowej z wiersza poleceń: adres i maskę, bramę, serwer DNS, adresy IPv6 i to, czy karta w ogóle działa.',
    examples: [
      'netsh interface ip set address GigabitEthernet0/0 static 192.168.1.10 255.255.255.0 192.168.1.1',
      'netsh interface ip set dns GigabitEthernet0/0 static 192.168.1.53',
    ],
  },
  {
    verb: 'hostname',
    for: HOSTS_T,
    syntax: ['hostname'],
    about: ['nazwa tego komputera.'],
    text: 'Wypisuje nazwę, pod jaką komputer występuje w sieci.',
    examples: ['hostname'],
  },
  {
    verb: 'type',
    for: HOSTS_T,
    syntax: ['type C:\\Windows\\System32\\drivers\\etc\\hosts', 'type <pobrany plik>'],
    about: ['nazwy zapisane na stałe na tym komputerze.', 'treść pliku pobranego z FTP.'],
    text: 'Pokazuje treść pliku tekstowego: hosts albo pliku pobranego z serwera FTP.',
    examples: ['type C:\\Windows\\System32\\drivers\\etc\\hosts'],
  },
  ...WIN_TOOL_DOCS,
  {
    verb: 'cls',
    for: HOSTS_T,
    syntax: ['cls'],
    about: ['pusty ekran terminala.'],
    text: 'Czyści ekran terminala – wcześniejsze wyniki znikają.',
    examples: ['cls'],
  },
];

/** polecenia trybu Linux (Debian/Ubuntu) */
export const LINUX_DOCS: CmdDoc[] = [
  {
    verb: 'ip',
    for: HOSTS_T,
    syntax: [
      'ip addr [show [dev <if>]]',
      'ip addr add <adres>/<prefiks> dev <if>',
      'ip addr del <adres>/<prefiks> dev <if>',
      'ip addr flush dev <if>',
      'ip link [show]',
      'ip link set <if> up | down',
      'ip route [show]',
      'ip -6 route [show]',
      'ip route add default via <brama>',
      'ip route del default',
      'ip neigh [show]',
      'ip neigh flush all',
    ],
    about: [
      'adresy na kartach (dev – tylko wskazana karta).',
      'nowy adres na karcie.',
      'zabranie karcie adresu.',
      'zabranie karcie wszystkich adresów.',
      'czy karty są włączone i mają kabel.',
      'karta działa albo jest odłączona programowo.',
      'którędy wychodzą pakiety IPv4.',
      'którędy wychodzą pakiety IPv6.',
      'wskazanie routera do pozostałych sieci.',
      'komputer przestaje wysyłać pakiety poza swoją sieć.',
      'sąsiedzi, których MAC komputer już zna (ARP i NDP).',
      'zapomnienie wszystkich sąsiadów.',
    ],
    text: 'Jedno polecenie do wszystkiego, co dotyczy kart: adresy (addr), stan kart (link), trasy (route) i znani sąsiedzi (neigh). Podgląd działa zawsze, zmiana – tylko przez sudo.',
    examples: ['ip a', 'sudo ip addr add 192.168.1.10/24 dev GigabitEthernet0/0', 'sudo ip route add default via 192.168.1.1', 'ip route'],
  },
  {
    verb: 'ping',
    for: HOSTS_T,
    syntax: ['ping [-c <liczba>] [-4 | -6] <host>'],
    about: ['sprawdzenie łączności z hostem; -c ustala, ile razy pytamy, -4 / -6 wybiera IPv4 albo IPv6.'],
    text: 'Sprawdza, czy drugi komputer odpowiada: wysyła mu prośby o echo (ICMP) i liczy odpowiedzi. W symulatorze bez -c wysyła 4 prośby i kończy.',
    examples: ['ping -c 2 192.168.1.1'],
  },
  {
    verb: 'traceroute',
    for: HOSTS_T,
    syntax: ['traceroute [-4 | -6] <host>'],
    about: ['lista routerów na drodze do hosta.'],
    text: 'Pokazuje, przez które routery idzie pakiet: każda kolejna sonda może przejść o jeden router dalej, a router, na którym się zatrzyma, zgłasza się nadawcy.',
    examples: ['traceroute 192.168.2.10'],
  },
  {
    verb: 'tracepath',
    for: HOSTS_T,
    syntax: ['tracepath [-4 | -6] <host>'],
    about: ['lista routerów na drodze do hosta.'],
    text: 'Pokazuje drogę pakietu tak samo jak traceroute.',
    examples: ['tracepath 192.168.2.10'],
  },
  {
    verb: 'dhclient',
    for: ['pc'],
    pack: 'dhcp',
    syntax: ['dhclient <if>', 'dhclient -r <if>'],
    about: ['prośba o adres do serwera DHCP.', 'oddanie adresu serwerowi DHCP.'],
    text: 'Prosi serwer DHCP o adres dla karty albo oddaje adres, który karta od niego dostała. Tylko przez sudo.',
    examples: ['sudo dhclient GigabitEthernet0/0', 'sudo dhclient -r GigabitEthernet0/0'],
  },
  {
    verb: 'resolvectl',
    for: HOSTS_T,
    pack: 'dns',
    syntax: ['resolvectl status', 'resolvectl dns <if> <adres>', 'resolvectl flush-caches'],
    about: ['który serwer DNS jest ustawiony.', 'wskazanie innego serwera DNS.', 'zapomnienie zapamiętanych odpowiedzi DNS.'],
    text: 'Pokazuje i zmienia, który serwer DNS odpowiada na pytania tego komputera, i czyści zapamiętane odpowiedzi. Zmiana serwera – przez sudo.',
    examples: ['resolvectl status', 'sudo resolvectl dns GigabitEthernet0/0 192.168.1.53'],
  },
  {
    verb: 'nslookup',
    for: HOSTS_T,
    pack: 'dns',
    syntax: ['nslookup <nazwa>', 'nslookup -type=AAAA <nazwa>'],
    about: ['jaki adres IPv4 ma nazwa.', 'jaki adres IPv6 ma nazwa.'],
    text: 'Pyta ustawiony serwer DNS o adres nazwy. Wpisów z /etc/hosts nie bierze pod uwagę.',
    examples: ['nslookup www.szkola.lab'],
  },
  {
    verb: 'dig',
    for: HOSTS_T,
    pack: 'dns',
    syntax: ['dig <nazwa> [A | AAAA | MX]'],
    about: ['odpowiedź serwera DNS o wybrany rodzaj wpisu (bez typu – A).'],
    text: 'Pyta ustawiony serwer DNS o jeden rodzaj wpisu: adres IPv4, adres IPv6 albo serwer poczty.',
    examples: ['dig www.szkola.lab AAAA'],
  },
  {
    verb: 'host',
    for: HOSTS_T,
    pack: 'dns',
    syntax: ['host <nazwa>'],
    about: ['adres przypisany do nazwy.'],
    text: 'Najkrótszy sposób, żeby dowiedzieć się, jaki adres ma nazwa.',
    examples: ['host www.szkola.lab'],
  },
  {
    verb: 'hostname',
    for: HOSTS_T,
    syntax: ['hostname'],
    about: ['nazwa tego komputera.'],
    text: 'Wypisuje nazwę, pod jaką komputer występuje w sieci.',
    examples: ['hostname'],
  },
  {
    verb: 'sudo',
    for: HOSTS_T,
    syntax: ['sudo <polecenie>'],
    about: ['jednorazowe prawa administratora dla polecenia.'],
    text: 'Zwykły użytkownik może ustawienia tylko oglądać. Słowo sudo przed poleceniem daje mu na ten jeden raz prawa administratora, więc może je zmienić.',
    examples: ['sudo ip link set GigabitEthernet0/0 up'],
  },
  ...LINUX_TOOL_DOCS,
];

export const OS_DOCS: Record<'windows' | 'linux', CmdDoc[]> = { windows: WIN_DOCS, linux: LINUX_DOCS };

/** polecenia wspólne dla trybów systemu: pomoc, czyszczenie ekranu, wybór systemu komputera */
export const SHARED_VERBS = new Set(['help', 'clear', 'os']);

/** odpowiedniki poleceń symulatora – do komunikatu, gdy ktoś wpisze polecenie symulatora w trybie systemu */
const SIM_BASE: Record<'windows' | 'linux', Record<string, string[]>> = {
  windows: {
    show: ['ipconfig /all · route print · arp -a · ipconfig /displaydns'],
    interface: ['netsh interface set interface GigabitEthernet0/0 admin=enabled'],
    ip: [
      'netsh interface ip set address GigabitEthernet0/0 static <adres> <maska> <brama>',
      'netsh interface ipv6 add address GigabitEthernet0/0 <adres IPv6>/64',
    ],
    route: ['route add 0.0.0.0 mask 0.0.0.0 <brama> · route print'],
    dns: ['netsh interface ip set dns GigabitEthernet0/0 static <adres> · ipconfig /flushdns'],
    'dhcp-client': ['ipconfig /renew · ipconfig /release'],
    arp: ['arp -a · arp -d'],
    neighbors: ['arp -a'],
    trace: ['tracert <host>'],
    nslookup: ['nslookup <nazwa>'],
  },
  linux: {
    show: ['ip addr · ip route · ip neigh · cat /etc/resolv.conf'],
    interface: ['sudo ip link set GigabitEthernet0/0 up'],
    route: ['sudo ip route add default via <brama> · ip route'],
    dns: ['sudo resolvectl dns GigabitEthernet0/0 <adres> · resolvectl flush-caches'],
    'dhcp-client': ['sudo dhclient GigabitEthernet0/0 · sudo dhclient -r GigabitEthernet0/0'],
    arp: ['ip neigh · sudo ip neigh flush all'],
    neighbors: ['ip -6 neigh'],
    trace: ['traceroute <host>'],
  },
};
const SIM_TO_OS: Record<'windows' | 'linux', Record<string, string[]>> = {
  windows: { ...SIM_BASE.windows, ...TOOL_HINTS.windows },
  linux: { ...SIM_BASE.linux, ...TOOL_HINTS.linux },
};

// ---------- wspólne dla obu systemów ----------

function lookup(c: OsCtx, os: 'windows' | 'linux', name: string | undefined, type: string, server?: string): CliResult {
  if (!c.packs.dns) return res(os, [e('pakiet DNS jest wyłączony w tym projekcie')]);
  if (!name) return res(os, [e('podaj nazwę do sprawdzenia'), tip(os === 'windows' ? 'nslookup <nazwa>' : 'dig <nazwa>')]);
  if (server) {
    return res(os, [
      e('symulator pyta zawsze serwer DNS ustawiony na karcie – innego serwera nie można podać w poleceniu'),
      tip(
        os === 'windows'
          ? 'zmiana serwera DNS: netsh interface ip set dns GigabitEthernet0/0 static <adres>'
          : 'zmiana serwera DNS: sudo resolvectl dns GigabitEthernet0/0 <adres>',
      ),
    ]);
  }
  const t = type.toUpperCase();
  if (!['A', 'AAAA', 'MX'].includes(t))
    return res(os, [e(`serwer DNS w symulatorze przechowuje tylko wpisy A, AAAA i MX – „${type}” do nich nie należy`), tip('typy: A, AAAA, MX')]);
  return res(os, simLines(c.sim(`nslookup ${name} ${t}`)));
}

function pingCmd(c: OsCtx, os: 'windows' | 'linux', args: string[]): CliResult {
  const countOpt = os === 'windows' ? '-n' : '-c';
  let n = 4;
  let v = '';
  let host = '';
  const extra: CliLine[] = [];
  let explicit = false;
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a === countOpt) {
      n = Number(args[++k]);
      explicit = true;
      if (!Number.isInteger(n) || n < 1 || n > 20) return res(os, [e(`po ${countOpt} wpisz, ile razy pytać – od 1 do 20`), tip(`ping <host> ${countOpt} 4`)]);
    } else if (a === '-4' || a === '-6') v = a;
    else if (a.startsWith('-')) {
      if (os === 'windows' && a.toLowerCase() === '-t')
        return res(os, [e('opcja „-t” (ping bez końca) nie jest obsługiwana'), tip('liczbę prób ustawisz opcją: -n <liczba>')]);
      return res(os, [e(`symulator nie zna opcji „${a}”`), tip(`obsługiwane opcje: ${countOpt} <liczba>, -4, -6`)]);
    } else if (!host) host = a;
    else return res(os, [e(`nadmiarowy argument „${a}”`), tip(os === 'windows' ? 'ping <host> [-n <liczba>]' : 'ping [-c <liczba>] <host>')]);
  }
  if (!host) return res(os, [e('podaj adres albo nazwę'), tip(os === 'windows' ? 'ping <host> [-n <liczba>]' : 'ping [-c <liczba>] <host>')]);
  if (os === 'linux' && !explicit) extra.push(tip('w prawdziwym systemie ping bez -c działa aż do Ctrl+C – symulator wysyła 4 próby'));
  return res(os, [...extra, ...simLines(c.sim(`ping ${host} count ${n}${v ? ` ${v}` : ''}`))]);
}

function traceCmd(c: OsCtx, os: 'windows' | 'linux', verb: string, args: string[]): CliResult {
  let v = '';
  let host = '';
  for (const a of args) {
    if (a === '-4' || a === '-6') v = a;
    else if ((os === 'windows' && a.toLowerCase() === '-d') || (os === 'linux' && a === '-n')) continue;
    else if (a.startsWith('-')) return res(os, [e(`symulator nie zna opcji „${a}”`), tip('obsługiwane opcje: -4, -6')]);
    else host = a;
  }
  if (!host) return res(os, [e('podaj adres albo nazwę'), tip(`${verb} <host>`)]);
  return res(os, simLines(c.sim(`trace ${host}${v ? ` ${v}` : ''}`)));
}

// ---------- Windows ----------

function adapterRows(c: OsCtx, i: Iface, all: boolean): [string, string][] {
  const { d, packs } = c;
  const rows: [string, string][] = [];
  const media = mediaState(c.net, d, i);
  if (all) rows.push(['MAC Address', i.mac]);
  if (media) {
    rows.push(['Media State', media]);
    return rows;
  }
  if (all && packs.ipv4) rows.push(['Address Source', d.dhcp ? 'DHCP' : hasIp(i) ? 'ręcznie' : 'brak adresu']);
  if (packs.ipv6 && !all) for (const g of globals6(i)) rows.push(['IPv6 Address', `${g.addr}/${g.prefix}`]);
  if (packs.ipv6 && !all) rows.push(['Link-local IPv6 Address', linkLocalOf(i)]);
  if (packs.ipv4) {
    rows.push(['IPv4 Address', hasIp(i) ? i.ip : '']);
    rows.push(['Subnet Mask', hasIp(i) ? i.mask : '']);
    rows.push(['Default Gateway', d.gateway]);
  }
  if (packs.ipv6 && d.gateway6) rows.push(['IPv6 Gateway', d.gateway6]);
  if (all && packs.dns) rows.push(['DNS Server', d.dns]);
  if (packs.ipv6 && all) {
    for (const g of globals6(i)) rows.push(['IPv6 Address', `${g.addr}/${g.prefix}`]);
    rows.push(['Link-local IPv6 Address', linkLocalOf(i)]);
  }
  return rows;
}

function ipconfigOut(c: OsCtx, all: boolean): CliLine[] {
  const ifs = c.d.ifaces.filter((i) => !i.tunnel);
  const blocks = ifs.map((i) => ({ name: i.name, rows: adapterRows(c, i, all) }));
  const head: [string, string][] = all ? [['Host Name', c.d.name]] : [];
  const w = Math.max(...[...head, ...blocks.flatMap((b) => b.rows)].map((r) => r[0].length)) + 7;
  const lines: string[] = [];
  if (all) lines.push('', ...dotted(head, w));
  for (const b of blocks) lines.push('', `Adapter ${b.name}:`, ...dotted(b.rows, w));
  return lines.map(o);
}

function winIpconfig(c: OsCtx, args: string[]): CliResult {
  const os = 'windows';
  const opt = (args[0] ?? '').toLowerCase();
  const OPTS = ['/all', '/release', '/renew', '/flushdns', '/displaydns'];
  if (args.length > 1) return res(os, [e(`nadmiarowy argument „${args[1]}”`)]);
  if (!opt) return res(os, ipconfigOut(c, false));
  if (opt === '/all') return res(os, ipconfigOut(c, true));
  if (opt === '/?') return c.sim('help ipconfig');
  const i = mainIf(c.d);
  if (opt === '/release') {
    if (!c.d.dhcp) {
      return res(
        os,
        hasIp(i)
          ? [
              e(`${i.name} ma adres wpisany ręcznie (${i.ip}) – nie pochodzi z DHCP, więc nie ma czego zwalniać`),
              tip(`adres statyczny zmienisz poleceniem: netsh interface ip set address ${i.name} static <adres> <maska> <brama>`),
            ]
          : [e(`${i.name} nie ma adresu IPv4`), tip('adres z DHCP pobierzesz poleceniem: ipconfig /renew')],
      );
    }
    if (!hasIp(i)) return res(os, [e(`${i.name} nie ma teraz adresu z DHCP – nie ma czego zwalniać`), tip('nowy adres: ipconfig /renew')]);
    const r = c.sim('dhcp-client release');
    if (r.error) return res(os, simLines(r));
    return res(os, ipconfigOut(c, false));
  }
  if (opt === '/renew') {
    if (!c.packs.dhcp) return res(os, [e('pakiet DHCP jest wyłączony w tym projekcie'), tip('włącz go w menu „Pakiety”')]);
    const media = mediaState(c.net, c.d, i);
    if (media)
      return res(os, [
        e(`${i.name}: ${media} – zapytanie DHCP nie wyjdzie z komputera`),
        tip(media.startsWith('interfejs') ? `netsh interface set interface ${i.name} admin=enabled` : 'podłącz kabel narzędziem Kabel'),
      ]);
    const r = c.sim('dhcp-client start');
    if (r.error) return res(os, simLines(r));
    return res(os, [o(`${i.name}: wysłanie DHCP DISCOVER`), tip('po zakończeniu sprawdź adres: ipconfig')]);
  }
  if (opt === '/flushdns') {
    if (!c.packs.dns) return res(os, [e('pakiet DNS jest wyłączony w tym projekcie')]);
    const n = c.d.dnsCache.length;
    c.sim('dns flush');
    return res(os, dotted([['Pamięć podręczna DNS', `${n} ${plural(n, 'wpis', 'wpisy', 'wpisów')} usunięto`]]).map(o));
  }
  if (opt === '/displaydns') {
    if (!c.packs.dns) return res(os, [e('pakiet DNS jest wyłączony w tym projekcie')]);
    const cache = c.d.dnsCache;
    if (!cache.length) return res(os, [o('DNS Cache:'), o('(pamięć podręczna DNS jest pusta)')]);
    return res(os, [o('DNS Cache:'), ...dotted(cache.map((r) => [r.name, `${r.type.padEnd(5)} ${r.value}`])).map(o)]);
  }
  return res(os, [e(`ipconfig nie ma opcji „${args[0]}”`), ...didYouMean(opt, OPTS)]);
}

function winArp(c: OsCtx, args: string[]): CliResult {
  const os = 'windows';
  const opt = (args[0] ?? '').toLowerCase();
  if (opt === '-a' || opt === '-g') {
    const lines: CliLine[] = [];
    for (const i of c.d.ifaces.filter((x) => !x.tunnel)) {
      const rows = c.d.arp.filter((a) => a.iface === i.name).map((a) => [a.ip, a.mac]);
      lines.push(o(''), o(`Adapter ${i.name} (${hasIp(i) ? i.ip : 'brak adresu IPv4'}):`));
      lines.push(...(rows.length ? cols(['IP Address', 'MAC Address'], rows).map(o) : [o('(brak wpisów)')]));
    }
    return res(os, lines);
  }
  if (opt === '-d') {
    const ip = args[1];
    if (!ip || ip === '*') {
      const n = c.d.arp.length;
      c.sim('arp flush');
      return res(os, dotted([['Tablica ARP', `${n} ${plural(n, 'wpis', 'wpisy', 'wpisów')} usunięto`]]).map(o));
    }
    if (!c.d.arp.some((a) => a.ip === ip)) return res(os, [e(`w tablicy ARP nie ma adresu ${ip}`), tip('wpisy: arp -a')]);
    c.d.arp = c.d.arp.filter((a) => a.ip !== ip);
    return res(os, dotted([['Tablica ARP', `wpis ${ip} usunięto`]]).map(o));
  }
  if (opt === '-s') return res(os, [e('wpisy statyczne ARP (-s) nie są obsługiwane w symulatorze'), tip('obsługiwane: arp -a, arp -d [<adres>]')]);
  return res(os, [
    e(opt ? `arp nie ma opcji „${args[0]}”` : 'podaj opcję'),
    tip('arp -a – wyświetlenie tablicy'),
    tip('arp -d [<adres>] – usunięcie wpisu albo wszystkich'),
  ]);
}

function routePrint(c: OsCtx): CliLine[] {
  const rt = routingTable(c.net, c.d).filter((r) => r.active);
  const lines: string[] = [];
  if (c.packs.ipv4) {
    const v4 = rt.filter((r) => r.fam === 4).map((r) => [r.network, prefixToMask(r.prefix), r.kind === 'connected' ? 'direct' : r.nextHop, r.iface]);
    lines.push('', 'IPv4 Routes:', ...(v4.length ? cols(['Destination', 'Mask', 'Next Hop', 'Adapter'], v4) : ['(brak tras)']));
  }
  if (c.packs.ipv6) {
    const v6 = rt.filter((r) => r.fam === 6).map((r) => [`${r.network}/${r.prefix}`, r.kind === 'connected' ? 'direct' : r.nextHop, r.iface]);
    lines.push('', 'IPv6 Routes:', ...(v6.length ? cols(['Destination', 'Next Hop', 'Adapter'], v6) : ['(brak tras)']));
  }
  return lines.map(o);
}

function winRoute(c: OsCtx, args: string[]): CliResult {
  const os = 'windows';
  const a = args.filter((x) => x.toLowerCase() !== '-p');
  const op = (a[0] ?? '').toLowerCase();
  if (op === 'print') return res(os, routePrint(c));
  if (op === 'add') {
    const dest = a[1];
    const isDef6 = dest === '::/0';
    if (isDef6) {
      if (!a[2]) return res(os, [e('podaj bramę IPv6'), tip('route add ::/0 <brama>')]);
      return res(os, simLines(c.sim(`route add default via ${a[2]}`)));
    }
    if (a[2]?.toLowerCase() !== 'mask' || !a[3] || !a[4])
      return res(os, [e('składnia: route add <sieć> mask <maska> <brama>'), tip('brama domyślna: route add 0.0.0.0 mask 0.0.0.0 <brama>')]);
    if (dest !== '0.0.0.0' || a[3] !== '0.0.0.0') {
      return res(os, [e('komputer w symulatorze obsługuje tylko trasę domyślną (0.0.0.0 mask 0.0.0.0)'), tip(`route add 0.0.0.0 mask 0.0.0.0 ${a[4]}`)]);
    }
    return res(os, simLines(c.sim(`route add default via ${a[4]}`)));
  }
  if (op === 'delete') {
    if (a[1] === '0.0.0.0') return res(os, simLines(c.sim('route del default')));
    if (a[1] === '::/0') return res(os, simLines(c.sim('route del default -6')));
    return res(os, [
      e('komputer w symulatorze ma tylko trasę domyślną'),
      tip('route delete 0.0.0.0 – usunięcie bramy IPv4'),
      tip('route delete ::/0 – usunięcie bramy IPv6'),
    ]);
  }
  return res(os, [
    e(op ? `route nie ma polecenia „${a[0]}”` : 'podaj polecenie'),
    ...suggest(op, ['print', 'add', 'delete'], [tip('route print'), tip('route add 0.0.0.0 mask 0.0.0.0 <brama>'), tip('route delete 0.0.0.0')]),
  ]);
}

function winNetsh(c: OsCtx, args: string[]): CliResult {
  const os = 'windows';
  const t = args.map((x) => x.toLowerCase());
  const kv: Record<string, string> = {};
  const pos: string[] = [];
  args.forEach((x) => {
    const m = /^([a-z]+)=(.*)$/i.exec(x);
    if (m) kv[m[1].toLowerCase()] = unquote(m[2]);
    else pos.push(x);
  });
  const lp = pos.map((x) => x.toLowerCase());
  const SUPPORTED = [
    tip('netsh interface ip set address <karta> static <adres> <maska> [<brama>]'),
    tip('netsh interface ip set address <karta> dhcp'),
    tip('netsh interface ip set dns <karta> static <adres>'),
    tip('netsh interface ipv6 add address <karta> <adres>/<prefiks>'),
    tip('netsh interface ipv6 set interface <karta> routerdiscovery=enabled'),
    tip('netsh interface set interface <karta> admin=enabled | admin=disabled'),
  ];
  if (!['interface', 'int'].includes(lp[0] ?? '')) return res(os, [e('symulator obsługuje tylko netsh interface …'), ...SUPPORTED]);
  // netsh interface set interface <karta> admin=enabled|disabled
  if (lp[1] === 'set' && lp[2] === 'interface') {
    const i = ifaceArg(c.d, kv.name ?? pos[3], os);
    if (Array.isArray(i)) return res(os, i);
    const admin = (kv.admin ?? lp[4] ?? '').toLowerCase();
    if (!['enabled', 'enable', 'disabled', 'disable'].includes(admin))
      return res(os, [
        e('podaj stan karty'),
        tip(`netsh interface set interface ${i.name} admin=enabled`),
        tip(`netsh interface set interface ${i.name} admin=disabled`),
      ]);
    return res(os, simLines(c.sim(`interface ${i.name} ${admin.startsWith('enable') ? 'up' : 'down'}`)));
  }
  const famw = lp[1];
  if ((famw === 'ip' || famw === 'ipv4') && lp[2] === 'delete' && lp[3] === 'address') {
    const i = ifaceArg(c.d, kv.name ?? pos[4], os);
    if (Array.isArray(i)) return res(os, i);
    const ip = kv.addr ?? kv.address ?? pos[5];
    if (!ip || !isIp(ip))
      return res(os, [e('podaj adres IPv4 do usunięcia'), tip(`netsh interface ip delete address ${i.name} ${hasIp(i) ? i.ip : '<adres>'}`)]);
    if (i.ip !== ip) return res(os, [e(`${i.name} nie ma adresu ${ip}`), tip('adresy karty: ipconfig')]);
    return res(os, simLines(c.sim(`ip del ${ip}`)));
  }
  if (famw === 'ip' || famw === 'ipv4') {
    if (lp[2] !== 'set' || !['address', 'dns', 'dnsservers'].includes(lp[3] ?? '')) return res(os, [e('nieobsługiwana składnia netsh'), ...SUPPORTED]);
    const i = ifaceArg(c.d, kv.name ?? pos[4], os);
    if (Array.isArray(i)) return res(os, i);
    const rest = pos.slice(5);
    const source = (kv.source ?? rest[0] ?? '').toLowerCase();
    if (lp[3] === 'address') {
      if (source === 'dhcp') {
        if (!c.packs.dhcp) return res(os, [e('pakiet DHCP jest wyłączony w tym projekcie')]);
        const r = c.sim('dhcp-client start');
        return res(os, r.error ? simLines(r) : [o(`${i.name}: wysłanie DHCP DISCOVER`), tip('po zakończeniu sprawdź adres: ipconfig')]);
      }
      if (source !== 'static')
        return res(os, [e('podaj źródło adresu: static albo dhcp'), tip(`netsh interface ip set address ${i.name} static <adres> <maska> <brama>`)]);
      const ip = kv.address ?? rest[1];
      const mask = kv.mask ?? rest[2];
      const gw = kv.gateway ?? rest[3];
      if (!ip || !isIp(ip))
        return res(os, [e('podaj adres IPv4'), tip(`netsh interface ip set address ${i.name} static 192.168.1.10 255.255.255.0 192.168.1.1`)]);
      const p = mask ? maskToPrefix(mask) : null;
      if (p === null) return res(os, [e(mask ? `„${mask}” to nie jest poprawna maska` : 'podaj maskę podsieci'), tip('np. 255.255.255.0 (/24)')]);
      const r1 = c.sim(`ip add ${ip}/${p} dev ${i.name}`);
      if (r1.error) return res(os, simLines(r1));
      const out = simLines(r1);
      if (gw && gw.toLowerCase() !== 'none') {
        const r2 = c.sim(`route add default via ${gw}`);
        out.push(...simLines(r2));
      }
      return res(os, out);
    }
    // dns
    if (source === 'dhcp') {
      c.d.dns = '';
      return res(os, [o(`${i.name}: serwer DNS przyjdzie z DHCP`), tip('pobierz konfigurację: ipconfig /renew')]);
    }
    const ip = kv.address ?? (source === 'static' ? rest[1] : rest[0]);
    if (!ip || !fam(ip)) return res(os, [e('podaj adres serwera DNS'), tip(`netsh interface ip set dns ${i.name} static <adres>`)]);
    if (!c.packs.dns) return res(os, [e('pakiet DNS jest wyłączony w tym projekcie')]);
    return res(os, simLines(c.sim(`dns set ${ip}`)));
  }
  if (famw === 'ipv6') {
    if (!c.packs.ipv6) return res(os, [e('pakiet IPv6 jest wyłączony w tym projekcie')]);
    if ((lp[2] === 'add' || lp[2] === 'delete') && lp[3] === 'address') {
      const i = ifaceArg(c.d, kv.interface ?? pos[4], os);
      if (Array.isArray(i)) return res(os, i);
      const addr = kv.address ?? pos[5];
      if (!addr || fam(addr.split('/')[0]) !== 6) return res(os, [e('podaj adres IPv6'), tip(`netsh interface ipv6 add address ${i.name} 2001:db8:1::10/64`)]);
      if (lp[2] === 'delete') return res(os, simLines(c.sim(`ip del ${addr.split('/')[0]}`)));
      return res(os, simLines(c.sim(`ip add ${addr.includes('/') ? addr : `${addr}/64`} dev ${i.name}`)));
    }
    if (lp[2] === 'show' && (lp[3] === 'neighbors' || lp[3] === 'neighbours')) {
      const rows = c.d.nd.map((n) => [n.ip, n.mac, n.iface]);
      return res(os, rows.length ? cols(['Adres IPv6', 'Adres MAC', 'Karta'], rows).map(o) : [o('(brak sąsiadów IPv6)')]);
    }
    if (lp[2] === 'delete' && (lp[3] === 'neighbors' || lp[3] === 'neighbours')) {
      const n = c.d.nd.length;
      c.sim('neighbors flush');
      return res(os, dotted([['Sąsiedzi IPv6', `${n} usunięto`]]).map(o));
    }
    if (lp[2] === 'set' && lp[3] === 'interface') {
      const i = ifaceArg(c.d, kv.interface ?? pos[4], os);
      if (Array.isArray(i)) return res(os, i);
      const rd = (kv.routerdiscovery ?? '').toLowerCase();
      if (!['enabled', 'disabled'].includes(rd))
        return res(os, [
          e('podaj routerdiscovery=enabled albo routerdiscovery=disabled'),
          tip(`netsh interface ipv6 set interface ${i.name} routerdiscovery=enabled`),
        ]);
      const r = c.sim(rd === 'enabled' ? 'ipv6 autoconf' : 'ipv6 autoconf off');
      return res(
        os,
        r.lines.length
          ? simLines(r)
          : [
              o(`${i.name}: ogłoszenia routera (SLAAC) ${rd === 'enabled' ? 'włączone – komputer wysyła Router Solicitation' : 'wyłączone'}`),
              tip('wynik: ipconfig'),
            ],
      );
    }
    if (lp[2] === 'delete' && lp[3] === 'route') {
      if (pos[4] !== '::/0') return res(os, [e('komputer w symulatorze obsługuje tylko trasę domyślną ::/0')]);
      return res(os, simLines(c.sim('route del default -6')));
    }
    if (lp[2] === 'add' && lp[3] === 'route') {
      if (pos[4] !== '::/0')
        return res(os, [
          e('komputer w symulatorze obsługuje tylko trasę domyślną ::/0'),
          tip('netsh interface ipv6 add route ::/0 GigabitEthernet0/0 <brama>'),
        ]);
      const i = ifaceArg(c.d, pos[5], os);
      if (Array.isArray(i)) return res(os, i);
      const gw = kv.nexthop ?? pos[6];
      if (!gw) return res(os, [e('podaj bramę IPv6'), tip(`netsh interface ipv6 add route ::/0 ${i.name} <brama>`)]);
      return res(os, simLines(c.sim(`route add default via ${gw}`)));
    }
    return res(os, [e('nieobsługiwana składnia netsh interface ipv6'), ...SUPPORTED]);
  }
  void t;
  return res(os, [e('nieobsługiwana składnia netsh'), ...SUPPORTED]);
}

function runWindows(c: OsCtx): CliResult | null {
  const os = 'windows';
  const tk = tokens(c.line);
  const verb = (tk[0] ?? '').toLowerCase();
  const args = tk.slice(1);
  switch (verb) {
    case 'ipconfig':
      return winIpconfig(c, args);
    case 'ping':
      return pingCmd(c, os, args);
    case 'tracert':
      return traceCmd(c, os, 'tracert', args);
    case 'nslookup': {
      let type = 'A';
      const rest: string[] = [];
      for (const a of args) {
        const m = /^-(?:type|q|querytype)=(\w+)$/i.exec(a);
        if (m) type = m[1];
        else rest.push(a);
      }
      return lookup(c, os, rest[0], type, rest[1]);
    }
    case 'arp':
      return winArp(c, args);
    case 'route':
      return winRoute(c, args);
    case 'netsh':
      return winNetsh(c, args);
    case 'hostname':
      return res(os, [o(c.d.name)]);
    case 'cls':
      return { lines: [], clear: true };
  }
  return runWindowsTools(c, verb, args);
}

// ---------- Linux (Debian/Ubuntu) ----------

function ipFlags(i: Iface, net: Network, d: Device): { flags: string; state: string } {
  const st = ifaceStatus(net, d, i);
  if (st === 'disabled') return { flags: 'BROADCAST,MULTICAST', state: 'DOWN' };
  if (st === 'no-link') return { flags: 'NO-CARRIER,BROADCAST,MULTICAST,UP', state: 'DOWN' };
  return { flags: 'BROADCAST,MULTICAST,UP,LOWER_UP', state: 'UP' };
}

function ipAddrOut(c: OsCtx, v: '' | '-4' | '-6', only?: Iface, linkOnly = false): CliLine[] {
  const lines: string[] = [];
  c.d.ifaces
    .filter((i) => !i.tunnel)
    .forEach((i, k) => {
      if (only && i !== only) return;
      const f = ipFlags(i, c.net, c.d);
      lines.push(`${k + 1}: ${i.name}: <${f.flags}> mtu 1500 state ${f.state}`);
      lines.push(`    link/ether ${i.mac.toLowerCase()} brd ff:ff:ff:ff:ff:ff`);
      if (linkOnly) return;
      if (v !== '-6' && c.packs.ipv4 && hasIp(i))
        lines.push(`    inet ${cidr(i.ip, i.mask)} brd ${broadcastOf(i.ip, i.mask)} scope global ${c.d.dhcp ? 'dynamic ' : ''}${i.name}`);
      if (v !== '-4' && c.packs.ipv6) {
        for (const g of globals6(i)) lines.push(`    inet6 ${g.addr}/${g.prefix} scope global${g.origin === 'auto' ? ' dynamic' : ''}`);
        lines.push(`    inet6 ${linkLocalOf(i)}/64 scope link`);
      }
    });
  return lines.map(o);
}

function ipRouteOut(c: OsCtx, v6: boolean): CliLine[] {
  const rt = routingTable(c.net, c.d).filter((r) => r.fam === (v6 ? 6 : 4));
  const lines: string[] = [];
  for (const r of rt.filter((x) => x.kind === 'default')) lines.push(`default via ${r.nextHop} dev ${r.iface || '?'}${r.active ? '' : ' linkdown'}`);
  for (const r of rt.filter((x) => x.kind === 'connected')) {
    const i = c.d.ifaces.find((x) => x.name === r.iface);
    lines.push(`${r.network}/${r.prefix} dev ${r.iface} proto kernel scope link${!v6 && i && hasIp(i) ? ` src ${i.ip}` : ''}${r.active ? '' : ' linkdown'}`);
  }
  if (v6) for (const i of c.d.ifaces.filter((x) => !x.tunnel && ifaceStatus(c.net, c.d, x) === 'up')) lines.push(`fe80::/64 dev ${i.name} proto kernel`);
  return lines.length ? lines.map(o) : [o('(brak tras)')];
}

function linuxIp(c: OsCtx, root: boolean, args: string[], raw: string): CliResult {
  const os = 'linux';
  let v: '' | '-4' | '-6' = '';
  const a: string[] = [];
  for (const x of args) {
    if (x === '-4' || x === '-6') v = x;
    else a.push(x);
  }
  const obj = a[0] ?? '';
  const sub = a[1] ?? '';
  const isObj = (word: string, full: string, min = 1) => word.length >= min && full.startsWith(word);
  const devOf = (list: string[]) => {
    const k = list.indexOf('dev');
    return k >= 0 ? list[k + 1] : undefined;
  };
  const show = (s: string) => !s || ['show', 'list', 'ls', 'sh', 'lst'].includes(s);
  const USAGE = [tip('ip addr · ip link · ip route · ip neigh')];

  if (!obj) return res(os, [e('podaj obiekt: addr, link, route albo neigh'), ...USAGE]);
  if (isObj(obj, 'address')) {
    if (show(sub)) {
      const name = devOf(a) ?? (sub && a[2]) ?? undefined;
      const only = name ? ifaceArg(c.d, name, os) : undefined;
      if (Array.isArray(only)) return res(os, only);
      return res(os, ipAddrOut(c, v, only));
    }
    if (sub === 'add' || sub === 'del' || sub === 'delete' || sub === 'flush') {
      if (!root) return res(os, NEED_ROOT(raw));
      const dev = devOf(a);
      const i = ifaceArg(c.d, dev, os);
      if (Array.isArray(i)) return res(os, i);
      if (sub === 'flush') return res(os, simLines(c.sim(`ip del dev ${i.name}`)));
      const addr = a[2];
      if (!addr || addr === 'dev' || !addr.includes('/'))
        return res(os, [e('podaj adres z prefiksem'), tip(`sudo ip addr ${sub === 'add' ? 'add' : 'del'} 192.168.1.10/24 dev ${i.name}`)]);
      if (sub === 'add') return res(os, simLines(c.sim(`ip add ${addr} dev ${i.name}`)));
      return res(os, simLines(c.sim(`ip del ${addr.split('/')[0]}`)));
    }
    return res(os, [e(`po „ip addr” symulator nie rozumie słowa „${sub}”`), ...suggest(sub, ['show', 'add', 'del', 'flush'], [tip('show, add, del, flush')])]);
  }
  if (isObj(obj, 'link')) {
    if (show(sub)) return res(os, ipAddrOut(c, v, undefined, true));
    if (sub === 'set') {
      if (!root) return res(os, NEED_ROOT(raw));
      const name = a[2] === 'dev' ? a[3] : a[2];
      const i = ifaceArg(c.d, name, os);
      if (Array.isArray(i)) return res(os, i);
      const st = a.find((x) => x === 'up' || x === 'down');
      if (!st) return res(os, [e('podaj stan: up albo down'), tip(`sudo ip link set ${i.name} up`)]);
      return res(os, simLines(c.sim(`interface ${i.name} ${st}`)));
    }
    return res(os, [e(`po „ip link” symulator nie rozumie słowa „${sub}”`), ...suggest(sub, ['show', 'set'], [tip('show, set')])]);
  }
  if (isObj(obj, 'route')) {
    if (show(sub)) return res(os, ipRouteOut(c, v === '-6'));
    if (sub === 'add' || sub === 'del' || sub === 'delete') {
      if (!root) return res(os, NEED_ROOT(raw));
      const dest = a[2];
      const isDef = dest === 'default' || dest === '0.0.0.0/0' || dest === '::/0';
      if (!isDef) return res(os, [e('komputer w symulatorze obsługuje tylko trasę domyślną (default)'), tip('sudo ip route add default via <brama>')]);
      if (sub === 'add') {
        const k = a.indexOf('via');
        const gw = k >= 0 ? a[k + 1] : undefined;
        if (!gw) return res(os, [e('podaj bramę: via <adres>'), tip('sudo ip route add default via 192.168.1.1')]);
        return res(os, simLines(c.sim(`route add default via ${gw}`)));
      }
      return res(os, simLines(c.sim(`route del default${v === '-6' || dest === '::/0' ? ' -6' : ''}`)));
    }
    return res(os, [e(`po „ip route” symulator nie rozumie słowa „${sub}”`), ...suggest(sub, ['show', 'add', 'del'], [tip('show, add, del')])]);
  }
  if (isObj(obj, 'neighbour') || isObj(obj, 'neighbor')) {
    if (show(sub)) {
      const rows = [...(v !== '-6' && c.packs.ipv4 ? c.d.arp : []), ...(v !== '-4' && c.packs.ipv6 ? c.d.nd : [])].map(
        (n) => `${n.ip} dev ${n.iface} lladdr ${n.mac.toLowerCase()} REACHABLE`,
      );
      return res(os, rows.length ? rows.map(o) : [o('(brak wpisów)')]);
    }
    if (sub === 'flush') {
      if (!root) return res(os, NEED_ROOT(raw));
      const n = (c.packs.ipv4 ? c.d.arp.length : 0) + (c.packs.ipv6 ? c.d.nd.length : 0);
      if (c.packs.ipv4) c.sim('arp flush');
      if (c.packs.ipv6) c.sim('neighbors flush');
      return res(os, dotted([['Tablica sąsiadów (ARP/NDP)', `${n} ${plural(n, 'wpis', 'wpisy', 'wpisów')} usunięto`]]).map(o));
    }
    return res(os, [e(`po „ip neigh” symulator nie rozumie słowa „${sub}”`), ...suggest(sub, ['show', 'flush'], [tip('show, flush')])]);
  }
  return res(os, [
    e(`„${obj}” – po ip wpisz, czym chcesz się zająć: adresami, kartami, trasami albo sąsiadami`),
    ...suggest(obj, ['addr', 'link', 'route', 'neigh'], USAGE),
  ]);
}

function runLinux(c: OsCtx): CliResult | null {
  const os = 'linux';
  const raw = c.line.trim();
  let tk = tokens(raw);
  let root = false;
  const piped = linuxPipeline(c, raw);
  if (piped) return piped;
  if (tk[0] === 'sudo') {
    if (tk.length === 1) return res(os, [e('podaj polecenie do wykonania jako administrator'), tip('sudo <polecenie>')]);
    root = true;
    tk = tk.slice(1);
    const inner = raw.replace(/^sudo\s+/, '');
    if (!LINUX_DOCS.some((d) => d.verb === tk[0]) && !LINUX_TOOL_VERBS.has(tk[0])) return c.user(inner);
  }
  const verb = tk[0] ?? '';
  const args = tk.slice(1);
  // polecenie bez „sudo”, tak jak je wpisano (z cudzysłowami) – do podpowiedzi „sudo …” gotowej do skopiowania
  const cmdText = root ? raw.replace(/^sudo\s+/, '') : raw;
  switch (verb) {
    case 'ip':
      return linuxIp(c, root, args, cmdText);
    case 'ping':
      return pingCmd(c, os, args);
    case 'traceroute':
    case 'tracepath':
      return traceCmd(c, os, verb, args);
    case 'dhclient': {
      if (!c.packs.dhcp) return res(os, [e('pakiet DHCP jest wyłączony w tym projekcie')]);
      if (!root) return res(os, NEED_ROOT(cmdText));
      if (args.includes('-6')) return res(os, [e('DHCPv6 nie jest obsługiwany – IPv6 komputer dostaje z SLAAC (ogłoszeń routera)'), tip('adresy: ip -6 addr')]);
      const name = args.find((x) => !x.startsWith('-'));
      const i = name ? ifaceArg(c.d, name, os) : mainIf(c.d);
      if (Array.isArray(i)) return res(os, i);
      if (args.includes('-r')) {
        if (!c.d.dhcp || !hasIp(i))
          return res(os, [
            e(`${i.name} nie ma adresu z DHCP – nie ma czego zwalniać`),
            ...(hasIp(i) ? [tip(`adres statyczny usuniesz: sudo ip addr del ${cidr(i.ip, i.mask)} dev ${i.name}`)] : []),
          ]);
        const r = c.sim('dhcp-client release');
        return res(os, r.error ? simLines(r) : [o(`${i.name}: adres z DHCP zwolniony`), tip('stan karty: ip addr')]);
      }
      const media = mediaState(c.net, c.d, i);
      if (media)
        return res(os, [
          e(`${i.name}: ${media} – zapytanie DHCP nie wyjdzie z komputera`),
          tip(media.startsWith('interfejs') ? `sudo ip link set ${i.name} up` : 'podłącz kabel narzędziem Kabel'),
        ]);
      const r = c.sim('dhcp-client start');
      return res(os, r.error ? simLines(r) : [o(`${i.name}: wysłanie DHCP DISCOVER`), tip('po zakończeniu sprawdź adres: ip addr')]);
    }
    case 'resolvectl': {
      if (!c.packs.dns) return res(os, [e('pakiet DNS jest wyłączony w tym projekcie')]);
      const sub = args[0] ?? 'status';
      if (sub === 'status')
        return res(
          os,
          dotted([
            ['Link', mainIf(c.d).name],
            ['DNS Servers', c.d.dns || '(brak)'],
          ]).map(o),
        );
      if (sub === 'flush-caches') {
        const n = c.d.dnsCache.length;
        c.sim('dns flush');
        return res(os, dotted([['Pamięć podręczna DNS', `${n} ${plural(n, 'wpis', 'wpisy', 'wpisów')} usunięto`]]).map(o));
      }
      if (sub === 'dns') {
        const i = ifaceArg(c.d, args[1], os);
        if (Array.isArray(i)) return res(os, i);
        if (!args[2])
          return res(
            os,
            dotted([
              ['Link', i.name],
              ['DNS Servers', c.d.dns || '(brak)'],
            ]).map(o),
          );
        if (!root) return res(os, NEED_ROOT(cmdText));
        return res(os, simLines(c.sim(`dns set ${args[2]}`)));
      }
      return res(os, [
        e(`po „resolvectl” symulator nie rozumie słowa „${sub}”`),
        ...suggest(
          sub,
          ['status', 'dns', 'flush-caches'],
          [tip('resolvectl status · sudo resolvectl dns GigabitEthernet0/0 <adres> · resolvectl flush-caches')],
        ),
      ]);
    }
    case 'nslookup': {
      let type = 'A';
      const rest: string[] = [];
      for (const a of args) {
        const m = /^-(?:type|q|query)=(\w+)$/i.exec(a);
        if (m) type = m[1];
        else rest.push(a);
      }
      return lookup(c, os, rest[0], type, rest[1]);
    }
    case 'dig': {
      const server = args.find((x) => x.startsWith('@'));
      const rest = args.filter((x) => !x.startsWith('@') && !x.startsWith('+'));
      const type = rest.find((x) => /^(A|AAAA|MX)$/i.test(x)) ?? 'A';
      const name = rest.find((x) => !/^(A|AAAA|MX)$/i.test(x));
      return lookup(c, os, name, type, server?.slice(1));
    }
    case 'host': {
      let type = 'A';
      const rest = [...args];
      const k = rest.indexOf('-t');
      if (k >= 0) {
        type = rest[k + 1] ?? 'A';
        rest.splice(k, 2);
      }
      return lookup(c, os, rest[0], type, rest[1]);
    }
    case 'hostname':
      return res(os, [o(c.d.name.toLowerCase())]);
    case 'os':
      if (c.d.type === 'server') return res(os, [e('serwer w symulatorze działa zawsze w systemie Pingwinek')]);
      return null;
  }
  return runLinuxTools(c, verb, args, root, cmdText, raw);
}

// ---------- wejście ----------

/** Polecenie trybu systemu albo null (to nie jest polecenie tego systemu). */
export function runOsCommand(c: OsCtx): CliResult | null {
  const parts = splitAnd(c.line);
  if (parts.length > 1) {
    // polecenie1 && polecenie2 – kolejne tylko po powodzeniu poprzedniego
    const lines: CliLine[] = [];
    for (const p of parts) {
      if (!p.trim()) return { lines: [...lines, e('puste polecenie przy „&&”')], error: true };
      const r = c.user(p.trim());
      lines.push(...r.lines.filter((l) => l.kind !== 'os' || !lines.some((x) => x.kind === 'os')));
      if (r.clear || r.error) return { lines, error: r.error, clear: r.clear };
    }
    return { lines };
  }
  if (c.d.os !== 'windows' && c.d.os !== 'linux') return null;
  const r = c.d.os === 'windows' ? runWindows(c) : runLinux(c);
  return r && withHelpLine(c.d.os, c.line, r);
}

/** po błędzie: pusty wiersz i „pomoc: help <polecenie>” (raz, także przy && i sudo) */
function withHelpLine(os: 'windows' | 'linux', line: string, r: CliResult): CliResult {
  if (!r.error || r.lines.some((l) => l.text.startsWith('pomoc: '))) return r;
  const tk = tokens(line.trim());
  const verb = ((tk[0] === 'sudo' && tk[1] ? tk[1] : tk[0]) ?? '').toLowerCase();
  const known = OS_DOCS[os].some((d) => d.verb === verb);
  return { ...r, lines: [...r.lines, o(''), tip(known ? `pomoc: help ${verb}` : 'pomoc: help')] };
}

/** podział na „&&” poza cudzysłowami */
function splitAnd(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = '';
  for (let k = 0; k < line.length; k++) {
    const ch = line[k];
    if (q) {
      if (ch === q) q = '';
    } else if (ch === '"' || ch === "'") q = ch;
    else if (ch === '&' && line[k + 1] === '&') {
      out.push(cur);
      cur = '';
      k++;
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

/** Komunikat, gdy w trybie systemu wpisano polecenie symulatora (albo nieznane słowo). */
export function osUnknown(d: Device, verb: string, simVerb: string | null): CliResult {
  const os = d.os as 'windows' | 'linux';
  const name = os === 'windows' ? 'Okienka' : 'Pingwinek';
  const inName = os === 'windows' ? 'w systemie Okienka' : 'w Pingwinku';
  const help = [o(''), tip('pomoc: help')];
  if (simVerb) {
    const eq = SIM_TO_OS[os][simVerb] ?? [];
    const r = res(os, [e(`„${simVerb}” to polecenie symulatora, a ten komputer działa w trybie ${name}`), ...eq.map((x) => tip(`${inName}: ${x}`))]);
    return { ...r, lines: [...r.lines, ...help] };
  }
  const r = res(os, [e(`nie znam polecenia „${verb}” w trybie ${name}`), ...didYouMean(verb, [...OS_DOCS[os].map((x) => x.verb), ...SHARED_VERBS])]);
  return { ...r, lines: [...r.lines, ...help] };
}

/** Znak zachęty terminala zależny od trybu systemu. */
export function osPrompt(d: Device): string {
  if (d.os === 'windows') return 'C:\\Users\\uczen>';
  if (d.os === 'linux') return `uczen@${d.name.toLowerCase()}:${shortPath(cwdOf(d))}$`;
  return `${d.name}>`;
}
