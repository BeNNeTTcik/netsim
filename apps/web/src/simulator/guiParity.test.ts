// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Zgodność okna urządzenia z terminalem: każdą czynność z okna (polecenie symulatora wysyłane przez gui(…)
// w DeviceWindow.tsx) da się zrobić w terminalu urządzenia i daje ten sam wynik.
// Dla każdego przypadku: sieć A – polecenie z okna, sieć B – jego odpowiednik pokazywany w stopce okna
// (osEquivalent: Słupki, Okienka albo Pingwinek) wpisany w terminalu. Stan obu sieci i ruch, który polecenie
// uruchamia (ping, DHCP, HTTP…), muszą być takie same.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CliActions, osEquivalent, runCommand } from '@netsim/engine/cli';
import type { Device, Network } from '@netsim/engine/model';
import { ALL_PACKS } from '@netsim/engine/packs';
import { buildScenario } from '@netsim/engine/scenarios';

interface Case {
  /** scenariusz i wariant, z którego bierzemy sieć */
  sc: [string, string?];
  /** polecenia przygotowania (polecenia symulatora) – urządzenie: polecenia */
  prep?: Record<string, string[]>;
  dev: string;
  /** polecenie wysyłane przez okno */
  line: string;
  /** brak odpowiednika w terminalu jest zamierzony – podaj powód (widać go w stopce okna jako „bez polecenia”) */
  noTerminal?: string;
  /** pola urządzenia, które terminal ustawia inaczej z zamierzonego powodu (powód w komentarzu przy przypadku) */
  ignore?: string[];
}

const ROUTER: Case['sc'] = ['tunnel', 'jeden-koniec'];
const SWITCH: Case['sc'] = ['security', 'bez-ochrony'];
const HOSTS: Case['sc'] = ['services', 'adresy'];
const LIN = { PC2: ['os pingwinek'] };

const r = (line: string, extra: Partial<Case> = {}): Case => ({ sc: ROUTER, dev: 'R1', line, ...extra });
const s = (line: string, extra: Partial<Case> = {}): Case => ({ sc: SWITCH, dev: 'SW1', line, ...extra });
/** ta sama czynność na komputerze z Okienkami (PC1) i z Pingwinkiem (PC2); win / lin – powód braku odpowiednika w danym systemie */
const pc = (line: string, extra: Partial<Case> & { win?: string; lin?: string } = {}): Case[] => {
  const { win, lin, prep, ...rest } = extra;
  const p1 = prep?.PC1 ? { PC1: prep.PC1 } : undefined;
  return [
    { sc: HOSTS, dev: 'PC1', line, ...rest, prep: p1, noTerminal: win },
    { sc: HOSTS, dev: 'PC2', line, ...rest, prep: { PC2: [...LIN.PC2, ...(prep?.PC1 ?? [])] }, noTerminal: lin },
  ];
};
const NO_WIN = {
  nc: 'Okienka nie mają programu do wysyłania surowych danych TCP/UDP (jak nc) – tylko okno Narzędzia',
  mail: 'klient poczty to aplikacja z oknem, nie polecenie terminala',
};
const srv = (line: string, extra: Partial<Case> = {}): Case => ({ sc: HOSTS, dev: 'SRV1', line, ...extra });

const CASES: Case[] = [
  // ----- router (Słupki) -----
  r('set hostname BRZEG'),
  r('interface GigabitEthernet0/2 up'),
  r('interface GigabitEthernet0/1 down'),
  r('interface GigabitEthernet0/1 loss 10'),
  r('ip add 10.9.9.1/24 dev GigabitEthernet0/2'),
  r('ip add 2001:db8:9::1/64 dev GigabitEthernet0/2'),
  r('ip del 203.0.113.1'),
  r('ip del 2001:db8:1::1'),
  r('route add 10.5.0.0/16 via 203.0.113.2'),
  r('route add 2001:db8:5::/64 via 2001:db8:1::10'),
  r('route del default'),
  r('arp flush'),
  r('neighbors flush'),
  r('dhcp-server add LAN net 192.168.7.0/24 gw 192.168.7.1 range 192.168.7.100-192.168.7.150 dns 192.168.7.10'),
  r('dhcp-server del LAN', { prep: { R1: ['dhcp-server add LAN net 192.168.7.0/24 gw 192.168.7.1 range 192.168.7.100-192.168.7.150'] } }),
  r('dhcp-relay set dev GigabitEthernet0/0 server 203.0.113.2'),
  r('dhcp-relay del dev GigabitEthernet0/0', { prep: { R1: ['dhcp-relay set dev GigabitEthernet0/0 server 203.0.113.2'] } }),
  r('tunnel add tun0 mode 6in4 local 203.0.113.1 remote 198.51.100.2'),
  r('tunnel del tun0', { prep: { R1: ['tunnel add tun0 mode 6in4 local 203.0.113.1 remote 198.51.100.2'] } }),
  r('nat64 enable prefix 64:ff9b::/96 pool 203.0.113.1'),
  r('nat64 disable', { prep: { R1: ['nat64 enable prefix 64:ff9b::/96 pool 203.0.113.1'] } }),
  r('nat64 flush', { prep: { R1: ['nat64 enable prefix 64:ff9b::/96 pool 203.0.113.1'] } }),
  r('ping 203.0.113.2 count 2'),
  r('trace 203.0.113.2'),
  r('ports gig 6', { noTerminal: 'zmiana liczby portów to wymiana modułów sprzętu, nie polecenie' }),

  // ----- przełącznik (Słupki) -----
  s('set hostname DOSTEP'),
  s('interface GigabitEthernet0/3 down'),
  s('vlan add 20 name GOSCIE'),
  s('vlan del 20', { prep: { SW1: ['vlan add 20'] } }),
  s('interface GigabitEthernet0/3 vlan 20', { prep: { SW1: ['vlan add 20'] } }),
  s('interface GigabitEthernet0/3 vlan 1', { prep: { SW1: ['vlan add 20', 'interface GigabitEthernet0/3 vlan 20'] } }),
  s('mac flush'),
  s('security dhcp-guard on'),
  s('security dhcp-guard off', { prep: { SW1: ['security dhcp-guard on'] } }),
  s('security savi on'),
  s('security ra-guard on'),
  s('security port GigabitEthernet0/8 trusted'),
  s('security port GigabitEthernet0/8 untrusted', { prep: { SW1: ['security port GigabitEthernet0/8 trusted'] } }),
  s('security port GigabitEthernet0/3 max-mac 1'),
  s('security port GigabitEthernet0/3 max-mac 1 action shutdown'),
  s('security port GigabitEthernet0/3 max-mac off', { prep: { SW1: ['security port GigabitEthernet0/3 max-mac 1'] } }),
  s('security port GigabitEthernet0/3 dot1x on'),
  s('security port GigabitEthernet0/3 dot1x off', { prep: { SW1: ['security port GigabitEthernet0/3 dot1x on'] } }),
  s('security port GigabitEthernet0/3 reset'),
  s('security binding add 02:00:00:00:00:99 192.168.1.99 port GigabitEthernet0/3'),
  s('security binding del 192.168.1.99', { prep: { SW1: ['security binding add 02:00:00:00:00:99 192.168.1.99 port GigabitEthernet0/3'] } }),
  s('security user add jan tajne1'),
  s('security user del jan', { prep: { SW1: ['security user add jan tajne1'] } }),
  s('ports gig 10', { noTerminal: 'zmiana liczby portów to wymiana modułów sprzętu, nie polecenie' }),

  // ----- komputer: Okienka (PC1) i Pingwinek (PC2) -----
  ...pc('set hostname KOMP', { win: 'w Okienkach nazwę komputera zmienia się w ustawieniach systemu, nie poleceniem' }),
  ...pc('dhcp-client release'),
  ...pc('dhcp-client start'),
  ...pc('arp flush'),
  ...pc('neighbors flush'),
  ...pc('dns flush'),
  ...pc('ip add 192.168.1.77/24 dev GigabitEthernet0/0'),
  ...pc('ip add 2001:db8:7::7/64 dev GigabitEthernet0/0'),
  ...pc('ipv6 autoconf'),
  ...pc('ipv6 autoconf off'),
  ...pc('dns set 192.168.1.20'),
  ...pc('route add default via 192.168.1.2'),
  ...pc('route del default'),
  ...pc('interface GigabitEthernet0/0 down'),
  ...pc('interface GigabitEthernet0/0 loss 20', { win: 'Okienka nie mają polecenia do symulowania strat (jak tc netem)' }),
  ...pc('ping 192.168.1.10 count 2'),
  ...pc('trace 192.168.1.10'),
  ...pc('nslookup www.szkola.lab A'),
  // w32tm zapisuje serwer czasu na stałe (tak działa w systemie), okno synchronizuje jednorazowo
  ...pc('ntp sync 192.168.1.10', { ignore: ['ntpPeer'] }),
  ...pc('tcp-send 192.168.1.10 port 9 size 4000', { win: NO_WIN.nc }),
  ...pc('udp-send 192.168.1.10 port 9 size 4000', { win: NO_WIN.nc }),
  ...pc('dot1x login user jan pass tajne1', { win: 'logowanie 802.1X w Okienkach ustawia się we właściwościach karty, nie poleceniem' }),
  ...pc('dot1x logoff', { win: 'logowanie 802.1X w Okienkach ustawia się we właściwościach karty, nie poleceniem' }),
  ...pc('print 192.168.1.10 doc raport.pdf', { win: 'drukowanie w Okienkach idzie z okna programu, nie z terminala' }),
  ...pc('ftp ftp.szkola.lab get zadanie.txt user uczen pass haslo123'),
  ...pc('ftp ftp.szkola.lab list user uczen pass haslo123'),
  ...pc('http www.szkola.lab /'),
  ...pc('https www.szkola.lab /'),
  ...pc('mail account uczen@szkola.lab pass haslo123', { win: NO_WIN.mail, lin: NO_WIN.mail }),
  ...pc('mail send nauczyciel@szkola.lab Praca', { prep: { PC1: ['mail account uczen@szkola.lab pass haslo123'] }, win: NO_WIN.mail, lin: NO_WIN.mail }),
  ...pc('mail check', { prep: { PC1: ['mail account uczen@szkola.lab pass haslo123'] }, win: NO_WIN.mail, lin: NO_WIN.mail }),
  { sc: HOSTS, dev: 'PC1', line: 'os pingwinek', noTerminal: 'zmiana systemu to wybór w oknie, nie polecenie systemu' },

  // ----- serwer (Pingwinek) -----
  srv('set hostname SERWER'),
  srv('ip del 192.168.1.10'),
  // apache2 obsługuje HTTP i HTTPS – systemctl stop apache2 wyłącza oba, a przełącznik w oknie tylko HTTP
  srv('service http off', { ignore: ['services.https'] }),
  srv('service dns off'),
  srv('service dns on', { prep: { SRV1: ['service dns off'] } }),
  srv('dns64 enable prefix 64:ff9b::/96'),
  srv('dns64 disable', { prep: { SRV1: ['dns64 enable prefix 64:ff9b::/96'] } }),
  srv('service ftp off'),
  srv('service dhcp off'),
  srv('service dhcp on', { prep: { SRV1: ['service dhcp off'] } }),
  srv('dns-record add sklep.szkola.lab A 192.168.1.30'),
  srv('dns-record del www.szkola.lab A'),
  srv('web set /oferta.html Nowa oferta szkoly'),
  srv('web del /', { prep: { SRV1: ['web set /stara.html Stara strona'] } }),
  srv('set certificate sklep.szkola.lab'),
  srv('ftp-file add plan.txt Plan lekcji'),
  srv('ftp-file del zadanie.txt'),
  srv('user add ola haslo1'),
  srv('user add uczen nowehaslo'),
  srv('user del uczen'),
  srv('set mail-domain szkola.lab'),
  srv('ports gig 1 te 2', { noTerminal: 'karty sieciowe to wyposażenie serwera, nie polecenie' }),
  // plik dhcpd.conf nie ma nazw pul – pula z terminala dostaje nazwę nadaną przez symulator
  srv('dhcp-server add GOSCIE net 192.168.2.0/24 gw 192.168.2.1 range 192.168.2.100-192.168.2.150', { ignore: ['pools.name'] }),
  srv('dhcp-server del LAN'),
];

/** ruch uruchomiony przez polecenie: nazwa akcji i argumenty (urządzenie – po nazwie) */
function recorder(log: string[]): CliActions {
  return new Proxy({} as CliActions, {
    get:
      (_, k) =>
      (...args: unknown[]) =>
        log.push(`${String(k)}(${JSON.stringify(args.map((x) => (x && typeof x === 'object' && 'name' in x ? (x as Device).name : x)))})`),
  });
}

function prepared(c: Case): Network {
  const net = buildScenario(...c.sc);
  for (const [name, lines] of Object.entries(c.prep ?? {})) {
    const d = net.devices.find((x) => x.name === name)!;
    for (const line of lines) expect(runCommand(net, d, line, recorder([]), ALL_PACKS).error, `${name}: ${line}`).toBeFalsy();
  }
  return net;
}

/**
 * Stan sieci do porównania. Nowe interfejsy (np. tunel) dostają losowy adres MAC, a od niego adres link-local –
 * zamieniamy je na znaczniki, bo obie strony losują inne. `ignore` – pola urządzenia pomijane z zamierzonego powodu.
 */
function snapshot(net: Network, before: string, dev: string, ignore: string[] = []): unknown {
  const known = new Set(before.match(/02:[0-9A-F]{2}(:[0-9A-F]{2}){4}|fe80::[0-9a-f:]+/g) ?? []);
  const text = JSON.stringify(net).replace(/02:[0-9A-F]{2}(:[0-9A-F]{2}){4}|fe80::[0-9a-f:]+/g, (m) => (known.has(m) ? m : 'NOWY'));
  const out = JSON.parse(text) as Network;
  const d = out.devices.find((x) => x.name === dev) as unknown as Record<string, unknown>;
  for (const path of ignore) {
    const [k, sub] = path.split('.');
    if (!sub) delete d[k];
    else if (Array.isArray(d[k])) for (const item of d[k] as Record<string, unknown>[]) delete item[sub];
    else delete (d[k] as Record<string, unknown>)[sub];
  }
  return out;
}

/** odpowiednik z okna wpisany w terminalu; Słupki: kroki „ · ” od trybu uprzywilejowanego */
function viaTerminal(net: Network, d: Device, eq: string, act: CliActions): string[] {
  const errs: string[] = [];
  const slupki = d.type === 'router' || d.type === 'switch';
  const lines = slupki ? ['enable', ...eq.split(' · '), 'end'] : [eq];
  for (const line of lines) {
    const res = runCommand(net, d, line, act, ALL_PACKS, true);
    // „end” w trybie uprzywilejowanym (gdy odpowiednik nie wszedł w konfigurację) to nie błąd odpowiednika
    if (line === 'end' && res.error) continue;
    const bad = res.lines.filter((l) => l.kind === 'err');
    if (res.error || bad.length) errs.push(`${line} → ${res.lines.map((l) => l.text).join(' | ')}`);
  }
  return errs;
}

describe('okno urządzenia ↔ terminal', () => {
  it.each(CASES.map((c) => [`${c.dev}: ${c.line}`, c] as const))('%s', (_label, c) => {
    // jedna budowa (adresy MAC i zegar są losowane) i jej wierna kopia
    const netA = prepared(c);
    const netB = structuredClone(netA);
    const before = JSON.stringify(netA);
    const dA = netA.devices.find((x) => x.name === c.dev)!;
    const dB = netB.devices.find((x) => x.name === c.dev)!;
    // odpowiednik liczony przed wykonaniem, tak jak w Simulator.tsx (np. „ip del” potrzebuje bieżącej maski)
    const eq = osEquivalent(dB, c.line);
    if (c.noTerminal) {
      expect(eq, `${c.line}: oczekiwano jawnego braku odpowiednika ('')`).toBe('');
      return;
    }
    expect(eq, `brak odpowiednika w terminalu dla „${c.line}” – dopisz go w simToSlupki / simToOs`).toBeTruthy();

    const logA: string[] = [];
    const logB: string[] = [];
    const ra = runCommand(netA, dA, c.line, recorder(logA), ALL_PACKS);
    expect(ra.error, `okno: ${c.line} → ${ra.lines.map((l) => l.text).join(' | ')}`).toBeFalsy();
    expect(viaTerminal(netB, dB, eq!, recorder(logB)), `terminal: ${eq}`).toEqual([]);

    expect(logB, `ruch po „${eq}”`).toEqual(logA);
    expect(snapshot(netB, before, c.dev, c.ignore), `stan sieci po „${eq}”`).toEqual(snapshot(netA, before, c.dev, c.ignore));
  });
});

describe('każda czynność okna ma przypadek w tym teście', () => {
  const src = readFileSync(new URL('./DeviceWindow.tsx', import.meta.url), 'utf8');
  /** „verb sub” z szablonów gui(`…`) i gui('…'); część zmienna (${…}) zastępujemy „*” */
  const key = (line: string) =>
    line
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => (w.includes('${') ? '*' : w))
      .join(' ');
  const inWindow = new Set<string>();
  for (const m of src.matchAll(/gui\(\s*(?:`([^`]*)`|'([^']*)')/g)) {
    const line = m[1] ?? m[2];
    // szablon z poleceniem wybieranym w kodzie (`${secure ? 'https' : 'http'} …`) – oba warianty są w CASES
    if (!line.startsWith('${')) inWindow.add(key(line));
  }
  for (const m of src.matchAll(/gui\(\s*dev\.\w+ \? '([^']*)' : '([^']*)'/g)) inWindow.add(key(m[1])).add(key(m[2]));
  const covered = (k: string) => {
    const [v, sub] = k.split(' ');
    return CASES.some((c) => {
      const [cv, csub] = c.line.split(/\s+/);
      return cv === v && (sub === undefined || sub === '*' || csub === sub);
    });
  };
  it.each([...inWindow].sort())('„%s”', (k) => {
    expect(covered(k), `dopisz przypadek dla polecenia okna „${k}” w guiParity.test.ts`).toBe(true);
  });
});
