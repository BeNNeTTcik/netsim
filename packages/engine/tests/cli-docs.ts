// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Generator dokumentacji poleceń Okienek, Pingwinka i Słupków (docs/cli.md): każde polecenie jest naprawdę wykonywane w symulatorze,
// więc pomoc, przykłady wyników i komunikaty błędów w dokumentacji zgadzają się z tym, co zobaczy uczeń.
//   npx tsx packages/engine/tests/cli-docs.ts           – zapis docs/cli.md
//   npx tsx packages/engine/tests/cli-docs.ts --check   – tylko sprawdzenie, czy dokumentacja jest aktualna (CI)
import { readFileSync, writeFileSync } from 'node:fs';
import type { CliActions, CmdDoc } from '../src/cli';
import type { Sim as SimT } from '../src/engine';
import type { Device, Network } from '../src/model';

// symulator losuje MAC, xid DHCP, porty i przesunięcie zegarów – stałe ziarno, żeby dokumentacja była powtarzalna
let seed = 2026;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};
// silnik ładowany dopiero po ustawieniu ziarna – część wartości (np. licznik adresów MAC) losuje się przy ładowaniu modułu
const { startFtp, startHttp, startMailCheck, startMailSend, startPrint } = await import('../src/apps');
const { prompt, runCommand, loadTerminals } = await import('../src/cli');
await loadTerminals();
const { Sim } = await import('../src/engine');
const { OS_DOCS } = await import('../src/oscli');
const { ALL_PACKS } = await import('../src/packs');
const { buildScenarioChecked, loadAllScenarios } = await import('../src/scenarios');
await loadAllScenarios();
const { slupkiDocs } = await import('../src/slupki');

const FILE = new URL('../../../docs/cli.md', import.meta.url);
const BEGIN = '<!-- początek: generowane przez packages/engine/tests/cli-docs.ts – nie edytuj ręcznie -->';
const END = '<!-- koniec: generowane -->';

/** przykłady i błędy; „SRV1: …” – polecenie wpisane na serwerze zamiast na komputerze */
interface Ex {
  ok?: string[];
  err?: string[];
}

const HOSTS = 'C:\\Windows\\System32\\drivers\\etc\\hosts';
const CERT = '-keyout /etc/ssl/private/serwer.key -out /etc/ssl/certs/serwer.crt';

const WIN: Record<string, Ex> = {
  ipconfig: {
    ok: ['ipconfig', 'ipconfig /all', 'ipconfig /displaydns', 'ipconfig /flushdns', 'ipconfig /release', 'ipconfig /renew'],
    err: ['ipconfig /xyz', 'ipconfig /renow'],
  },
  ping: { ok: ['ping 192.168.1.10 -n 2', 'ping www.szkola.lab -n 1'], err: ['ping', 'ping 192.168.1.10 -t', 'ping 192.168.1.10 -n 50'] },
  tracert: { ok: ['tracert 192.168.1.10'], err: ['tracert'] },
  nslookup: {
    ok: ['nslookup www.szkola.lab', 'nslookup -type=MX szkola.lab'],
    err: ['nslookup', 'nslookup -type=TXT szkola.lab', 'nslookup www.szkola.lab 8.8.8.8'],
  },
  arp: { ok: ['arp -a', 'arp -d'], err: ['arp', 'arp -d 192.168.1.99'] },
  route: {
    ok: ['route print', 'route delete 0.0.0.0', 'route add 0.0.0.0 mask 0.0.0.0 192.168.1.1'],
    err: ['route add 10.0.0.0 mask 255.0.0.0 192.168.1.1', 'route prnt'],
  },
  netsh: {
    ok: [
      'netsh interface ip set address GigabitEthernet0/0 static 192.168.1.20 255.255.255.0 192.168.1.1',
      'netsh interface ip set dns GigabitEthernet0/0 static 192.168.1.10',
      'netsh interface ip set address GigabitEthernet0/0 dhcp',
      'netsh interface ipv6 show neighbors',
      'netsh interface ipv6 delete neighbors',
    ],
    err: [
      'netsh interface ip set address Ethernet static 192.168.1.20 255.255.255.0',
      'netsh interface ip set address GigabitEthernet0/0 static 192.168.1.20 255.255.0.255',
      'netsh wlan show profiles',
    ],
  },
  hostname: { ok: ['hostname'] },
  type: { ok: [`type ${HOSTS}`], err: ['type C:\\plik.txt'] },
  curl: {
    ok: ['curl http://www.szkola.lab/', 'curl https://www.szkola.lab/', 'curl -u uczen:haslo123 ftp://ftp.szkola.lab/'],
    err: ['curl', 'curl gopher://www.szkola.lab/'],
  },
  w32tm: {
    ok: ['w32tm /config /manualpeerlist:ntp.szkola.lab /syncfromflags:manual /update', 'w32tm /resync', 'w32tm /query /status'],
    err: ['w32tm /resync /computer:PC2'],
  },
  echo: { ok: [`echo 192.168.1.10 intranet.szkola.lab >> ${HOSTS}`, `type ${HOSTS}`], err: [`echo 192.168.1.10 >> ${HOSTS}`, 'echo test > C:\\plik.txt'] },
  dir: { ok: ['dir'] },
  time: { ok: ['time /t', 'date /t'], err: ['time 12:00'] },
  cls: {},
};

const LINUX: Record<string, Ex> = {
  ip: {
    ok: ['ip addr', 'ip route', 'ip neigh', 'sudo ip link set GigabitEthernet0/0 down', 'sudo ip link set GigabitEthernet0/0 up'],
    err: ['ip addr add 192.168.1.50/24 dev GigabitEthernet0/0', 'ip adr', 'ip route sho', 'sudo ip route add 10.0.0.0/8 via 192.168.1.1'],
  },
  ping: { ok: ['ping -c 2 192.168.1.10'], err: ['ping', 'ping -x 192.168.1.10'] },
  traceroute: { ok: ['traceroute 192.168.1.10'], err: ['traceroute'] },
  tracepath: { ok: ['tracepath 192.168.1.10'] },
  dhclient: {
    ok: ['sudo dhclient -r GigabitEthernet0/0', 'sudo dhclient GigabitEthernet0/0'],
    err: ['dhclient GigabitEthernet0/0', 'sudo dhclient -6 GigabitEthernet0/0'],
  },
  resolvectl: {
    ok: ['resolvectl status', 'sudo resolvectl dns GigabitEthernet0/0 192.168.1.10', 'resolvectl flush-caches'],
    err: ['resolvectl dns GigabitEthernet0/0 192.168.1.10', 'resolvectl statsu'],
  },
  nslookup: { ok: ['nslookup www.szkola.lab'], err: ['nslookup -type=TXT szkola.lab'] },
  dig: { ok: ['dig www.szkola.lab', 'dig szkola.lab MX'], err: ['dig @8.8.8.8 www.szkola.lab'] },
  host: { ok: ['host www.szkola.lab'], err: ['host'] },
  hostname: { ok: ['hostname'] },
  sudo: { ok: ['sudo ip link set GigabitEthernet0/0 up'], err: ['sudo'] },
  curl: { ok: ['curl http://www.szkola.lab/', 'curl -u uczen:haslo123 ftp://ftp.szkola.lab/'], err: ['curl gopher://www.szkola.lab/'] },
  wget: { ok: ['wget http://www.szkola.lab/'], err: ['wget'] },
  ntpdate: { ok: ['sudo ntpdate ntp.szkola.lab'], err: ['ntpdate ntp.szkola.lab', 'sudo ntpdate'] },
  timedatectl: { ok: ['timedatectl'] },
  nc: { ok: ['head -c 4000 /dev/zero | nc 192.168.1.10 9', 'nc -u 192.168.1.10 9'], err: ['nc -l 9', 'nc 192.168.1.10'] },
  nmcli: {
    ok: ['nmcli device status', 'nmcli connection modify GigabitEthernet0/0 802-1x.eap md5 802-1x.identity uczen 802-1x.password haslo123'],
    err: ['nmcli connection restart GigabitEthernet0/0'],
  },
  sysctl: {
    ok: ['sysctl net.ipv6.conf.GigabitEthernet0/0.autoconf', 'sudo sysctl -w net.ipv6.conf.GigabitEthernet0/0.autoconf=1'],
    err: ['sysctl -w net.ipv6.conf.GigabitEthernet0/0.autoconf=0', 'sysctl net.ipv6.conf.GigabitEthernet0/0.forwarding'],
  },
  lp: { err: ['lp referat.pdf'] },
  tc: {
    ok: ['sudo tc qdisc add dev GigabitEthernet0/0 root netem loss 20%', 'tc qdisc show', 'sudo tc qdisc del dev GigabitEthernet0/0 root'],
    err: ['tc qdisc add dev GigabitEthernet0/0 root netem loss 20%', 'sudo tc qdisc ad dev GigabitEthernet0/0 root netem loss 20%'],
  },
  hostnamectl: { ok: ['hostnamectl', 'sudo hostnamectl set-hostname pc2'], err: ['hostnamectl set-hostname pc-biuro'] },
  cat: { ok: ['cat /etc/resolv.conf', 'cat /etc/hosts', 'cat /etc/fstab', 'SRV1: cat /etc/bind/db.szkola.lab'], err: ['cat /etc/shadow', 'cat /etc'] },
  echo: {
    ok: ['echo "192.168.1.10 intranet.szkola.lab" | sudo tee -a /etc/hosts'],
    err: ['echo "192.168.1.10 intranet.szkola.lab" >> /etc/hosts', 'echo "nameserver 192.168.1.10" | tee /etc/resolv.conf'],
  },
  sed: { ok: ["sudo sed -i '/intranet/d' /etc/hosts"], err: ["sed -i '/intranet/d' /etc/hosts"] },
  ls: { ok: ['ls /', 'ls /usr', 'SRV1: ls /etc', 'SRV1: ls /var/www/html'], err: ['ls /etc/xyz', 'SRV1: ls /etc/ssl/private'] },
  cd: { ok: ['cd /etc', 'cat hostname', 'cd ..', 'cd /tmp', 'cd'], err: ['cd /etc/hosts', 'cd /root'] },
  pwd: { ok: ['cd /var', 'pwd', 'cd'] },
  nano: { ok: ['SRV1: sudo nano /var/www/html/index.html', 'nano /etc/hosts'], err: ['nano', 'nano /etc'] },
  rm: {
    ok: ['SRV1: echo "Plan lekcji: poniedziałek 8:00" | sudo tee /var/www/html/plan', 'SRV1: sudo rm /var/www/html/plan'],
    err: ['SRV1: rm /var/www/html/index.html', 'rm'],
  },
  systemctl: {
    ok: ['systemctl status', 'sudo systemctl stop vsftpd', 'sudo systemctl start vsftpd'],
    err: ['systemctl stop vsftpd', 'sudo systemctl stp vsftpd', 'sudo systemctl start nginx'],
  },
  service: { ok: ['service --status-all', 'sudo service bind9 restart'] },
  a2enmod: { ok: ['sudo a2dismod ssl', 'sudo a2enmod ssl'], err: ['sudo a2enmod rewrite'] },
  a2dismod: {},
  useradd: { ok: ['sudo useradd -m dyrektor', 'echo "dyrektor:Tajne2026" | sudo chpasswd'], err: ['sudo useradd -m nauczyciel', 'sudo useradd'] },
  userdel: { ok: ['sudo userdel -r dyrektor'], err: ['sudo userdel kowalski'] },
  openssl: {
    ok: ['openssl x509 -in /etc/ssl/certs/serwer.crt -noout -subject', `sudo openssl req -x509 -newkey rsa:2048 -nodes -subj "/CN=www.szkola.lab" ${CERT}`],
    err: [`openssl req -x509 -newkey rsa:2048 -nodes -subj "/CN=www.szkola.lab" ${CERT}`],
  },
};

// ---------- wykonanie poleceń ----------

const idRef = { current: 1 };
let t = 0;

function terminal(net: Network) {
  return (dev: Device, line: string): string[] => {
    const jobs: ((s: SimT) => void)[] = [];
    const act: CliActions = {
      ping: (x, h, n, v) => jobs.push((s) => s.startPing(x, h, n, v)),
      trace: (x, h, v) => jobs.push((s) => s.startTrace(x, h, v)),
      dhcp: (x) => jobs.push((s) => s.startDhcp(x)),
      autoconf: (x) => jobs.push((s) => s.startAutoconf(x)),
      dot1x: (x, u, pw) => jobs.push((s) => s.startDot1x(x, u, pw)),
      dot1xOff: (x) => jobs.push((s) => s.stopDot1x(x)),
      lookup: (x, n, ty) => jobs.push((s) => s.startLookup(x, n, ty)),
      http: (x, h, p, sec, v) => jobs.push((s) => startHttp(s, x, h, p, sec, v)),
      ftp: (x, h, op, v) => jobs.push((s) => startFtp(s, x, h, op, v)),
      mailSend: (x, to, subj) => jobs.push((s) => startMailSend(s, x, to, subj, `Wiadomość wysłana z komputera ${x.name}.`)),
      mailCheck: (x) => jobs.push((s) => startMailCheck(s, x)),
      ntp: (x, h) => jobs.push((s) => s.startNtp(x, h)),
      print: (x, h, doc, v) => jobs.push((s) => startPrint(s, x, h, doc, v)),
      tcpSend: (x, h, port, size, v) => jobs.push((s) => s.startTcpSend(x, h, port, size, v)),
      udpSend: (x, h, port, size, v) => jobs.push((s) => s.startUdpSend(x, h, port, size, v)),
      routing: (x) => jobs.push((s) => s.startRouting(x)),
    };
    // znak zachęty sprzed polecenia – tak jak widzi go uczeń, gdy pisze (enable, conf t zmieniają go dopiero potem)
    const pr = prompt(dev);
    const r = runCommand(net, dev, line, act, ALL_PACKS, true);
    const out = [`${pr} ${line}`, ...r.lines.map((l) => l.text)];
    if (jobs.length) {
      const s = new Sim(net, t, 0, idRef);
      s.packs = ALL_PACKS;
      jobs.forEach((j) => j(s));
      s.runAll();
      t = Math.ceil(s.endTime);
      const later = s.outputs.filter((x) => x.dev === dev.id).map((x) => x.text);
      if (later.length) out.push(...(out.at(-1) === '' ? [] : ['']), ...later);
    }
    return out.map((x) => x.trimEnd());
  };
}

function section(run: (dev: Device, line: string) => string[], devFor: (line: string) => [Device, string], doc: CmdDoc, ex: Ex): string[] {
  const [hd] = devFor('');
  const md = [`### ${doc.verb}`, '', '**Pomoc**', '', '```text', ...run(hd, `help ${doc.verb}`), '```', ''];
  const block = (lines: string[]) => lines.map((l) => run(...devFor(l))).flatMap((b, k) => (k ? ['', ...b] : b));
  if (ex.ok?.length) md.push('**Przykłady wyników**', '', '```text', ...block(ex.ok), '```', '');
  if (ex.err?.length) {
    md.push('**Błędy i podpowiedzi**', '');
    for (const l of ex.err) md.push('```text', ...block([l]), '```', '');
  }
  return md;
}

/** Słupki: przebieg sesji (kolejne polecenia zmieniają tryb) i błędy („enable · conf t · …” – najpierw przejście do trybu) */
const SLUPKI: Record<'router' | 'switch', { scenario: string; dev: string; ok: string[]; err: string[] }> = {
  router: {
    scenario: 'routing-dyn',
    dev: 'R1',
    ok: [
      'show ip interface brief',
      'enable',
      'configure terminal',
      'interface GigabitEthernet0/3',
      'ip address 10.0.99.1 255.255.255.0',
      'no shutdown',
      'exit',
      'ip route 172.16.0.0 255.255.0.0 10.0.12.2',
      'router ospf 1',
      'network 10.0.0.0 0.255.255.255 area 0',
      'exit',
      'ip dhcp pool GOSCIE',
      'network 10.0.99.0 255.255.255.0',
      'default-router 10.0.99.1',
      'range 10.0.99.100 10.0.99.150',
      'end',
      'show ip route',
      'show running-config',
    ],
    err: [
      'configure terminal',
      'enable · show ip',
      'enable · sh ip rute',
      'enable · c',
      'enable · conf t · hostnme R9',
      'enable · conf t · ip address 10.0.0.1 255.255.255.0',
    ],
  },
  switch: {
    scenario: 'security',
    dev: 'SW1',
    ok: [
      'show interfaces status',
      'enable',
      'configure terminal',
      'vlan 10',
      'name BIURO',
      'exit',
      'interface range g0/1 - 2',
      'description biurko nauczyciela',
      'switchport access vlan 10',
      'switchport port-security',
      'switchport port-security violation restrict',
      'interface GigabitEthernet0/8',
      'description do routera R1',
      'ip dhcp snooping trust',
      'exit',
      'ip dhcp snooping',
      'do show vlan brief',
      'end',
      'show interfaces status',
      'show interfaces GigabitEthernet0/1',
      'show port-security interface GigabitEthernet0/1',
      'show ip dhcp snooping',
      'show mac address-table count',
      'clear mac address-table interface GigabitEthernet0/3',
      'show running-config interface GigabitEthernet0/8',
    ],
    err: [
      'enable · conf t · switchport access vlan 10',
      'enable · conf t · vlan 5000',
      'enable · conf t · interface range g0/7 - 9',
      'enable · conf t · interface GigabitEthernet0/1 · switchport mode trunk',
      'enable · show mac address-table vlan',
    ],
  },
};

function slupkiSection(): string[] {
  const md = [
    '## Router i przełącznik – Słupki',
    '',
    'Router i przełącznik mają wiersz poleceń w stylu **Słupki** – z poziomami dostępu. Znak zachęty mówi, w którym trybie',
    'jesteś: `R1>` podgląd, `R1#` tryb uprzywilejowany (`enable`), `R1(config)#` konfiguracja (`configure terminal`) i tryby',
    'szczegółowe – interfejs, routing, pula DHCP, VLAN. `exit` cofa o jeden tryb, `end` wraca do `#`. Słowa można skracać do',
    'jednoznacznego początku (`conf t`, `sh ip ro`, `int GigabitEthernet0/0`, `no shut`), `?` albo `help` pokazuje polecenia bieżącego trybu,',
    'a `do <polecenie>` uruchamia podgląd bez wychodzenia z konfiguracji. Polecenie bez wyniku (np. zmiana trybu) nic nie wypisuje.',
    '',
    'Uproszczenia: NAT dynamiczny wskazuje sieć wewnętrzną wprost (bez listy dostępu), pula DHCP ma zakres `range` zamiast',
    'wykluczeń, tunel tworzy się jednym poleceniem `tunnel`, a `loss` ustawia gubienie ramek na kablu (polecenie symulatora).',
    'Zmiany działają od razu – `write memory` tylko to potwierdza.',
    '',
  ];
  for (const type of ['router', 'switch'] as const) {
    const ex = SLUPKI[type];
    const { net } = buildScenarioChecked(ex.scenario);
    const run = terminal(net);
    const dev = net.devices.find((x) => x.name === ex.dev)!;
    md.push(`### ${type === 'router' ? 'Router' : 'Przełącznik'}`, '');
    for (const m of slupkiDocs(type, ALL_PACKS)) {
      md.push(`**\`${ex.dev}${m.prompt}\` – polecenia w trybie ${m.name}**`, '', '| Polecenie | Co robi |', '|---|---|');
      for (const c of m.cmds) md.push(`| \`${c.syntax.replace(/\|/g, '\\|')}\` | ${c.about.replace(/\|/g, '\\|')} |`);
      md.push('');
    }
    md.push('**Przykładowa sesja**', '', '```text', ...ex.ok.flatMap((l) => run(dev, l)), '```', '', '**Błędy i podpowiedzi**', '');
    // każdy błąd na świeżej sieci; „a · b · polecenie” – najpierw (bez wypisywania) przejście do trybu
    for (const l of ex.err) {
      const fresh = buildScenarioChecked(ex.scenario).net;
      const run2 = terminal(fresh);
      const d2 = fresh.devices.find((x) => x.name === ex.dev)!;
      const steps = l.split(' · ');
      steps.slice(0, -1).forEach((x) => run2(d2, x));
      md.push('```text', ...run2(d2, steps.at(-1)!), '```', '');
    }
  }
  return md;
}

function generate(): string[] {
  const { net } = buildScenarioChecked('services', 'adresy');
  const run = terminal(net);
  const dev = (n: string) => net.devices.find((x) => x.name === n)!;
  const win = dev('PC1');
  const pc = dev('PC2');
  const srv = dev('SRV1');
  run(win, 'os okienka');
  run(pc, 'os pingwinek');
  const on =
    (home: Device) =>
    (line: string): [Device, string] => {
      const m = /^(SRV1): (.*)$/.exec(line);
      return m ? [srv, m[2]] : [home, line];
    };
  const md: string[] = [BEGIN, '', '## Komputer – Okienka', ''];
  for (const d of OS_DOCS.windows) md.push(...section(run, on(win), d, WIN[d.verb] ?? {}));
  md.push(
    '## Komputer i serwer – Pingwinek',
    '',
    'Zmiany konfiguracji wymagają `sudo` – bez niego terminal odpowiada, że zwykły użytkownik może ustawienia tylko oglądać, i podpowiada poprawne polecenie.',
    '',
  );
  const srvOnly = OS_DOCS.linux.filter((d) => !d.for.includes('pc'));
  for (const d of OS_DOCS.linux.filter((x) => x.for.includes('pc'))) md.push(...section(run, on(pc), d, LINUX[d.verb] ?? {}));
  md.push('## Serwer – usługi i pliki konfiguracyjne', '');
  for (const d of srvOnly) md.push(...section(run, on(srv), d, LINUX[d.verb] ?? {}));
  md.push(...slupkiSection(), END);
  return md;
}

const missing = [...OS_DOCS.windows.filter((d) => !(d.verb in WIN)), ...OS_DOCS.linux.filter((d) => !(d.verb in LINUX))].map((d) => d.verb);
if (missing.length) {
  console.error(`brak przykładów dla: ${missing.join(', ')} – dopisz je w packages/engine/tests/cli-docs.ts`);
  process.exit(1);
}

const doc = readFileSync(FILE, 'utf8');
const a = doc.indexOf(BEGIN);
const b = doc.indexOf(END);
if (a < 0 || b < a) {
  console.error('docs/cli.md: brak znaczników sekcji generowanej');
  process.exit(1);
}
const next = doc.slice(0, a) + generate().join('\n') + doc.slice(b + END.length);
if (process.argv.includes('--check')) {
  if (next !== doc) {
    console.error('docs/cli.md jest nieaktualne – uruchom: npm run docs:cli');
    process.exitCode = 1;
  } else console.log('docs/cli.md – aktualne');
} else {
  writeFileSync(FILE, next);
  console.log('docs/cli.md – zapisano');
}
