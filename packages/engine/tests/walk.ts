// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Przejście wszystkich scenariuszy tak jak uczeń: polecenia z podpowiedzi wpisane w terminalu (Windows / Linux na
// komputerach i serwerach, Słupki na routerach i przełącznikach), a czynności „tylko w oknie” – jako okno.
// Każde zadanie z automatycznym sprawdzeniem musi zostać zaliczone (sprawdzane po każdym poleceniu, jak w symulatorze).
// Uruchomienie z katalogu projektu:  npx tsx tests/walk.ts   (szczegóły poleceń: npx tsx tests/walk.ts -v)
// Kroki: „URZĄDZENIE> polecenie” – terminal; na routerze i przełączniku pełny znak zachęty Słupków, np.
// „R1(config-if)# no shutdown” – przejście sprawdza, że terminal jest w tym trybie; „URZĄDZENIE@ polecenie” – okno
// urządzenia (polecenie symulatora),
// „!kabel A:if B:if”, „!usun-kabel A B”, „!router NAZWA” – czynności myszką na schemacie, {MAC:NAZWA} – adres MAC karty.
import { buildScenarioChecked, loadAllScenarios, scenarioById, tasksOf } from '../src/scenarios';
import { Sim, SimEvent } from '../src/engine';
import { runCommand, prompt, CliActions, loadTerminals } from '../src/cli';
import { startFtp, startHttp, startMailCheck, startMailSend, startPrint } from '../src/apps';
import { packSet } from '../src/packs';
import { isSlupki } from '../src/slupki';
import { connect, createDevice } from '../src/model';

await Promise.all([loadAllScenarios(), loadTerminals()]);

const VERBOSE = process.argv.includes('-v');
let fails = 0;
const idRef = { current: 1 };

type Step = string; // "URZĄDZENIE> polecenie", "R1(config)# polecenie"  albo  "URZĄDZENIE@ polecenie" (okno)
function walk(id: string, variant: string | undefined, steps: Step[]) {
  const sc = scenarioById(id);
  const packs = packSet(sc.packs);
  const { net } = buildScenarioChecked(id, variant);
  const events: SimEvent[] = [];
  let t = 0;
  const problems: string[] = [];
  const tasks = tasksOf(sc, variant).filter((x) => x.check);
  const done = new Set<number>();
  const latch = () =>
    tasks.forEach((x, k) => {
      try {
        if (x.check!({ net, events })) done.add(k);
      } catch {
        /* */
      }
    });
  for (let st of steps) {
    // czynności myszką na schemacie: !kabel A:if B:if · !usun-kabel A B · !router NAZWA
    const g = /^!(\S+)\s+(.*)$/.exec(st);
    if (g) {
      const a = g[2].split(/\s+/);
      const byName = (n: string) => net.devices.find((x) => x.name === n)!;
      if (g[1] === 'kabel') {
        const [x, xi] = a[0].split(':');
        const [y, yi] = a[1].split(':');
        const r = connect(net, byName(x).id, byName(y).id, xi, yi);
        if (typeof r === 'string') problems.push(`kabel ${g[2]}: ${r}`);
      } else if (g[1] === 'usun-kabel') {
        const [x, y] = [byName(a[0]).id, byName(a[1]).id];
        net.links = net.links.filter((l) => !((l.a.dev === x && l.b.dev === y) || (l.a.dev === y && l.b.dev === x)));
      } else if (g[1] === 'router') createDevice(net, 'router', 480, 150, a[0]);
      latch();
      continue;
    }
    st = st.replace(/\{MAC:([^}]+)\}/g, (_, n) => net.devices.find((x) => x.name === n)!.ifaces[0].mac);
    const m = /^(\S+?)(@|>|#|\([a-z-]+\)#)\s(.*)$/.exec(st)!;
    const [, name, kind, line] = m;
    const d = net.devices.find((x) => x.name === name);
    if (!d) {
      problems.push(`brak urządzenia ${name}`);
      continue;
    }
    const jobs: ((s: Sim) => void)[] = [];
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
      mailSend: (x, to, subj) => jobs.push((s) => startMailSend(s, x, to, subj, 'test')),
      mailCheck: (x) => jobs.push((s) => startMailCheck(s, x)),
      ntp: (x, h) => jobs.push((s) => s.startNtp(x, h)),
      print: (x, h, doc, v) => jobs.push((s) => startPrint(s, x, h, doc, v)),
      tcpSend: (x, h, port, size, v) => jobs.push((s) => s.startTcpSend(x, h, port, size, v)),
      udpSend: (x, h, port, size, v) => jobs.push((s) => s.startUdpSend(x, h, port, size, v)),
      routing: (x) => jobs.push((s) => s.startRouting(x)),
    };
    if (kind !== '@' && isSlupki(d) && prompt(d) !== `${name}${kind}`) problems.push(`${name}${kind} ${line}  →  terminal jest w innym trybie: ${prompt(d)}`);
    const r = runCommand(net, d, line, act, packs, kind !== '@');
    const out = r.lines.map((l) => l.text);
    if (jobs.length) {
      const s = new Sim(net, t, 0, idRef);
      s.packs = packs;
      jobs.forEach((j) => j(s));
      s.runAll();
      events.push(...s.events);
      t = Math.ceil(s.endTime) + 1;
      out.push(...s.outputs.filter((o) => o.dev === d.id).map((o) => `[${o.kind}] ${o.text}`));
    }
    if (r.error)
      problems.push(
        `${name}${kind} ${line}  →  ${r.lines
          .filter((l) => l.kind === 'err')
          .map((l) => l.text)
          .join(' | ')}`,
      );
    if (VERBOSE) console.log(`  ${name}${kind} ${line}\n     ${out.join('\n     ')}`);
    latch();
  }
  const bad = tasks.filter((_, k) => !done.has(k));
  const ok = !bad.length && !problems.length;
  if (!ok) fails++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${id}${variant ? ` / ${variant}` : ''}: ${tasks.length - bad.length}/${tasks.length} zadań`);
  for (const p of problems) console.log(`       błąd polecenia: ${p}`);
  for (const b of bad) console.log(`       niezaliczone: ${b.text}`);
}

walk('lan', undefined, [
  'PC1> ping 192.168.1.11 -n 1',
  'PC2> arp -a',
  'PC3@ print 192.168.1.50 doc referat.pdf',
  'PC1> arp -d',
  'SW1> enable',
  'SW1# clear mac address-table',
  'PC1> ping 192.168.1.11 -n 1',
]);
walk('routing', 'wylaczone', [
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# interface GigabitEthernet0/0',
  'R1(config-if)# no shutdown',
  'R1(config-if)# interface GigabitEthernet0/1',
  'R1(config-if)# no shutdown',
  'R1(config-if)# end',
  'PC1> ping 192.168.2.10',
  'PC1> tracert 192.168.2.10',
  'PC2@ print 192.168.2.50 doc a.pdf',
  'PC3> route delete 0.0.0.0',
]);
walk('dhcp', 'bez-serwera', [
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# ip dhcp pool LAN',
  'R1(dhcp-config)# network 192.168.10.0 255.255.255.0',
  'R1(dhcp-config)# default-router 192.168.10.1',
  'R1(dhcp-config)# range 192.168.10.100 192.168.10.150',
  'R1(dhcp-config)# end',
  'PC1> ipconfig /renew',
  'PC2> ipconfig /renew',
  'PC3> ipconfig /renew',
  'PC1> ping 192.168.10.1 -n 1',
  'R1# show ip dhcp binding',
  'PC3> ipconfig /release',
  'PC3> ipconfig /renew',
]);
walk('static', 'bez-tras', [
  'PC1> ping 192.168.2.10 -n 1',
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# ip route 192.168.2.0 255.255.255.0 10.0.0.2',
  'R2> enable',
  'R2# configure terminal',
  'R2(config)# ip route 192.168.1.0 255.255.255.0 10.0.0.1',
  'PC1> ping 192.168.2.10 -n 1',
  'PC1> tracert 192.168.2.10',
]);
walk('vlan', 'bez-vlan', [
  'SW1> enable',
  'SW1# configure terminal',
  'SW1(config)# vlan 10',
  'SW1(config-vlan)# name BIURO',
  'SW1(config-vlan)# vlan 20',
  'SW1(config-vlan)# name GOSCIE',
  'SW1(config-vlan)# exit',
  'SW1(config)# interface GigabitEthernet0/1',
  'SW1(config-if)# switchport access vlan 10',
  'SW1(config-if)# int GigabitEthernet0/2',
  'SW1(config-if)# switchport access vlan 10',
  'SW1(config-if)# int GigabitEthernet0/3',
  'SW1(config-if)# sw acc vlan 20',
  'SW1(config-if)# int GigabitEthernet0/4',
  'SW1(config-if)# sw acc vlan 20',
  'SW1(config-if)# end',
  'SW1# show vlan',
  'PC1> ping 192.168.1.12 -n 1',
]);
walk('vlan-acl', 'vlany', [
  'SW1> enable',
  'SW1# configure terminal',
  'SW1(config)# interface g0/7',
  'SW1(config-if)# switchport mode trunk',
  'SW1(config-if)# switchport trunk allowed vlan 10,20',
  'SW1(config-if)# interface g0/8',
  'SW1(config-if)# switchport mode trunk',
  'SW1(config-if)# switchport trunk allowed vlan 10,20',
  'SW1(config-if)# end',
  'SW2> enable',
  'SW2# conf t',
  'SW2(config)# int g0/7',
  'SW2(config-if)# sw mode trunk',
  'SW2(config-if)# sw trunk allowed vlan 10,20',
  'SW2(config-if)# end',
  'SW2# show interfaces trunk',
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# interface g0/0',
  'R1(config-if)# no shutdown',
  'R1(config-if)# interface g0/0.10',
  'R1(config-subif)# encapsulation dot1Q 10',
  'R1(config-subif)# ip address 192.168.10.1 255.255.255.0',
  'R1(config-subif)# interface g0/0.20',
  'R1(config-subif)# encapsulation dot1Q 20',
  'R1(config-subif)# ip address 192.168.20.1 255.255.255.0',
  'R1(config-subif)# exit',
  'R1(config)# ip dhcp excluded-address 192.168.10.1 192.168.10.99',
  'R1(config)# ip dhcp excluded-address 192.168.10.200 192.168.10.254',
  'R1(config)# ip dhcp excluded-address 192.168.20.1 192.168.20.99',
  'R1(config)# ip dhcp excluded-address 192.168.20.200 192.168.20.254',
  'R1(config)# ip dhcp pool BIURO',
  'R1(dhcp-config)# network 192.168.10.0 255.255.255.0',
  'R1(dhcp-config)# default-router 192.168.10.1',
  'R1(dhcp-config)# ip dhcp pool GOSCIE',
  'R1(dhcp-config)# network 192.168.20.0 255.255.255.0',
  'R1(dhcp-config)# default-router 192.168.20.1',
  'R1(dhcp-config)# end',
  'PC1> ipconfig /renew',
  'PC2> ipconfig /renew',
  'PC3> ipconfig /renew',
  'PC4> ipconfig /renew',
  'PC1> ping 192.168.20.101 -n 1',
  'R1# configure terminal',
  'R1(config)# ip access-list extended GOSCIE-IN',
  'R1(config-ext-nacl)# permit icmp 192.168.20.0 0.0.0.255 192.168.10.0 0.0.0.255 echo-reply',
  'R1(config-ext-nacl)# deny ip 192.168.20.0 0.0.0.255 192.168.10.0 0.0.0.255',
  'R1(config-ext-nacl)# permit ip any any',
  'R1(config-ext-nacl)# interface g0/0.20',
  'R1(config-subif)# ip access-group GOSCIE-IN in',
  'R1(config-subif)# end',
  'PC4> ping 192.168.10.100 -n 1',
  'PC1> ping 192.168.20.101 -n 1',
  'R1# show access-lists',
  'R1# show running-config',
]);
walk('services', 'bez-adresow', [
  'PC1> ipconfig /renew',
  'PC2> ipconfig /renew',
  'PC1> nslookup www.szkola.lab',
  'PC1> curl http://www.szkola.lab/',
  'PC1> curl https://www.szkola.lab/',
  'PC1> curl ftp://uczen:haslo123@ftp.szkola.lab/zadanie.txt',
  'PC1@ mail account uczen@szkola.lab pass haslo123',
  'PC1@ mail send nauczyciel@szkola.lab Praca domowa',
  'PC2@ mail check',
  'PC1> w32tm /config /manualpeerlist:ntp.szkola.lab /syncfromflags:manual /update',
  'PC1> w32tm /resync',
]);
walk('relay', 'bez-przekaznika', [
  'PC1> ipconfig /renew',
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# interface GigabitEthernet0/0',
  'R1(config-if)# ip helper-address 10.0.10.10',
  'R1(config-if)# end',
  'PC1> ipconfig /renew',
  'PC1> ping 10.0.10.10 -n 1',
]);
walk('ipv6', 'link-local', [
  'PC1> netsh interface ipv6 set interface GigabitEthernet0/0 routerdiscovery=enabled',
  'PC2> netsh interface ipv6 set interface GigabitEthernet0/0 routerdiscovery=enabled',
  'PC1> ping 2001:db8:2::10 -n 1',
  'PC1> tracert 2001:db8:2::10',
  'PC3> ping 2001:db8:2::11 -n 1',
  'PC1> netsh interface ipv6 show neighbors',
]);
walk('dual', undefined, [
  'PC1> nslookup -type=AAAA www.szkola.lab',
  'PC1> curl -4 http://www.szkola.lab/',
  'PC1> curl -6 http://www.szkola.lab/',
  'PC2> nslookup www.szkola.lab',
]);
walk('transport', 'bez-strat', [
  'PC1> head -c 4000 /dev/zero | nc 192.168.2.10 9',
  'PC1> head -c 4000 /dev/zero | nc -u 192.168.2.10 9',
  'PC1> nc -u 192.168.2.10 5000',
  'PC1> nc 192.168.2.10 5000',
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# interface GigabitEthernet0/1',
  'R1(config-if)# loss 20',
  'R1(config-if)# end',
  'PC1> head -c 4000 /dev/zero | nc 192.168.2.10 9',
  'PC1> head -c 4000 /dev/zero | nc -u 192.168.2.10 9',
]);
walk('routing-dyn', 'statyczny', [
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# ip route 192.168.2.0 255.255.255.0 10.0.12.2',
  'R1(config)# ip route 192.168.3.0 255.255.255.0 10.0.13.2',
  'R1(config)# end',
  'R2> enable',
  'R2# configure terminal',
  'R2(config)# ip route 192.168.1.0 255.255.255.0 10.0.12.1',
  'R2(config)# ip route 192.168.3.0 255.255.255.0 10.0.23.2',
  'R3> enable',
  'R3# configure terminal',
  'R3(config)# ip route 192.168.1.0 255.255.255.0 10.0.13.1',
  'R3(config)# ip route 192.168.2.0 255.255.255.0 10.0.23.1',
  'PC1> ping 192.168.3.10',
  'PC1> ping 192.168.2.10',
  'R1# configure terminal',
  'R1(config)# interface GigabitEthernet0/2',
  'R1(config-if)# shutdown',
  'R1(config-if)# end',
  'PC1> ping 192.168.3.10 -n 1',
]);
walk('routing-dyn', 'rip', [
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# router rip',
  'R1(config-router)# network 192.168.1.0',
  'R1(config-router)# network 10.0.0.0',
  'R1(config-router)# end',
  'R2> enable',
  'R2# configure terminal',
  'R2(config)# router rip',
  'R2(config-router)# network 192.168.2.0',
  'R2(config-router)# network 10.0.0.0',
  'R3> enable',
  'R3# configure terminal',
  'R3(config)# router rip',
  'R3(config-router)# network 192.168.3.0',
  'R3(config-router)# network 10.0.0.0',
  'R1# show ip route',
  'PC1> ping 192.168.3.10',
  'PC1> ping 192.168.2.10',
  'R1# configure terminal',
  'R1(config)# interface GigabitEthernet0/2',
  'R1(config-if)# shutdown',
  'R1(config-if)# end',
  'R1# show ip route',
  'PC1> ping 192.168.3.10 -n 1',
]);
walk('routing-dyn', 'ospf', [
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# router ospf 1',
  'R1(config-router)# network 192.168.1.0 0.0.0.255 area 0',
  'R1(config-router)# network 10.0.0.0 0.255.255.255 area 0',
  'R1(config-router)# end',
  'R2> enable',
  'R2# configure terminal',
  'R2(config)# router ospf 1',
  'R2(config-router)# network 192.168.2.0 0.0.0.255 area 0',
  'R2(config-router)# network 10.0.0.0 0.255.255.255 area 0',
  'R3> enable',
  'R3# configure terminal',
  'R3(config)# router ospf 1',
  'R3(config-router)# network 192.168.3.0 0.0.0.255 area 0',
  'R3(config-router)# network 10.0.0.0 0.255.255.255 area 0',
  'R1# show ip ospf',
  'PC1> ping 192.168.3.10',
  'PC1> ping 192.168.2.10',
  'R1# configure terminal',
  'R1(config)# interface GigabitEthernet0/2',
  'R1(config-if)# ip ospf cost 50',
  'R1(config-if)# end',
  'R3(config-router)# exit',
  'R3(config)# interface GigabitEthernet0/1',
  'R3(config-if)# ip ospf cost 50',
  'R1# show ip route',
  'PC1> tracert 192.168.3.10',
]);
walk('nat', 'statyczny', [
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# interface GigabitEthernet0/0',
  'R1(config-if)# ip nat inside',
  'R1(config-if)# interface GigabitEthernet0/1',
  'R1(config-if)# ip nat outside',
  'R1(config-if)# exit',
  'R1(config)# ip nat inside source static 192.168.10.100 203.0.113.100',
  'PC-ZEWN> curl http://203.0.113.100/',
  'SRV-SZKOLA> ping -c 2 198.51.100.10',
  'PC1> ping 198.51.100.10 -n 1',
]);
walk('nat', 'dynamiczny', [
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# interface GigabitEthernet0/0',
  'R1(config-if)# ip nat inside',
  'R1(config-if)# interface GigabitEthernet0/1',
  'R1(config-if)# ip nat outside',
  'R1(config-if)# exit',
  'R1(config)# ip nat pool PULA 203.0.113.10 203.0.113.11 netmask 255.255.255.0',
  'R1(config)# ip nat inside source network 192.168.10.0 255.255.255.0 pool PULA',
  'R1(config)# end',
  'PC1> ping 198.51.100.10 -n 1',
  'PC2> ping 198.51.100.10 -n 1',
  'R1# show ip nat translations',
  'PC3> ping 198.51.100.10 -n 1',
]);
walk('nat', 'pat', [
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# interface GigabitEthernet0/0',
  'R1(config-if)# ip nat inside',
  'R1(config-if)# interface GigabitEthernet0/1',
  'R1(config-if)# ip nat outside',
  'R1(config-if)# exit',
  'R1(config)# ip nat inside source network 192.168.10.0 255.255.255.0 interface GigabitEthernet0/1 overload',
  'R1(config)# end',
  'PC1> ping 198.51.100.10 -n 1',
  'PC2> ping 198.51.100.10 -n 1',
  'PC3> ping 198.51.100.10 -n 1',
  'R1# show ip nat translations',
  'PC1> curl http://198.51.100.10/',
]);
walk('usterki-hosty', 'zgloszenie-1', [
  'PC1> ping 192.168.2.10 -n 1',
  'PC1> ipconfig',
  'PC1> route print',
  'PC1> route add 0.0.0.0 mask 0.0.0.0 192.168.1.1',
  'PC2> ipconfig',
  'PC2> arp -a',
  'PC2> route delete 0.0.0.0',
  'PC2> route add 0.0.0.0 mask 0.0.0.0 192.168.1.1',
  'PC3> netsh interface ip set address GigabitEthernet0/0 static 192.168.1.13 255.255.255.0 192.168.1.1',
  'PC4> netsh interface ip set address GigabitEthernet0/0 static 192.168.1.14 255.255.255.0 192.168.1.1',
  'PC1> ping 192.168.2.10 -n 1',
  'PC2> ping 192.168.2.10 -n 1',
  'PC3> ping 192.168.2.10 -n 1',
  'PC4> curl http://192.168.2.10/',
]);
walk('usterki-hosty', 'zgloszenie-2', [
  'PC1> netsh interface set interface GigabitEthernet0/0 admin=enabled',
  'PC2> route delete 0.0.0.0',
  'PC2> route add 0.0.0.0 mask 0.0.0.0 192.168.1.1',
  'PC3> netsh interface ip set address GigabitEthernet0/0 static 192.168.1.13 255.255.255.0 192.168.1.1',
  'SRV-WWW> ip route',
  'SRV-WWW> sudo ip route add default via 192.168.2.1',
  'PC1> ping 192.168.2.10 -n 1',
  'PC2> ping 192.168.2.10 -n 1',
  'PC3> ping 192.168.2.10 -n 1',
  'PC4> ping 192.168.2.10 -n 1',
]);
walk('usterki-dns', 'zgloszenie-1', [
  'PC1> curl http://192.168.2.80/',
  'PC1> ipconfig /all',
  'PC1> netsh interface ip set dns GigabitEthernet0/0 static 192.168.2.53',
  'PC2> netsh interface ip set dns GigabitEthernet0/0 static 192.168.2.53',
  'PC3> cat /etc/resolv.conf',
  'PC3> echo "nameserver 192.168.2.53" | sudo tee /etc/resolv.conf',
  'SRV-WWW> systemctl status',
  'SRV-DNS> cat /etc/bind/db.szkola.lab',
  "SRV-DNS> sudo sed -i 's/192.168.2.8$/192.168.2.80/' /etc/bind/db.szkola.lab",
  'SRV-DNS> cat /etc/bind/db.szkola.lab',
  'PC1> ipconfig /flushdns',
  'PC2> ipconfig /flushdns',
  'PC3> resolvectl flush-caches',
  'PC1> curl http://www.szkola.lab/',
  'PC2> curl http://www.szkola.lab/',
  'PC3> curl http://www.szkola.lab/',
]);
walk('usterki-dns', 'zgloszenie-2', [
  'SRV-DNS> ip route',
  'SRV-DNS> sudo ip route add default via 192.168.2.1',
  'SRV-DNS> cat /etc/bind/db.szkola.lab',
  "SRV-DNS> sudo sed -i 's/^ww /www /' /etc/bind/db.szkola.lab",
  'PC2> ipconfig /all',
  'PC2> netsh interface ip set dns GigabitEthernet0/0 static 192.168.2.53',
  'PC3> cat /etc/hosts',
  "PC3> sudo sed -i '/www.szkola.lab/d' /etc/hosts",
  'PC1> ipconfig /flushdns',
  'PC2> ipconfig /flushdns',
  'PC3> resolvectl flush-caches',
  'PC1> curl http://www.szkola.lab/',
  'PC2> curl http://www.szkola.lab/',
  'PC3> curl http://www.szkola.lab/',
]);
walk('tunnel', 'jeden-koniec', [
  'PC1> ping 2001:db8:2::10 -n 1',
  'R2> enable',
  'R2# show running-config',
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# tunnel tun0 mode 6in4 source 203.0.113.1 destination 198.51.100.2',
  'R1(config)# interface tun0',
  'R1(config-if)# ipv6 address 2001:db8:ff::1/64',
  'R1(config-if)# exit',
  'R1(config)# ipv6 route 2001:db8:2::/64 2001:db8:ff::2',
  'R1(config)# end',
  'PC1> ping 2001:db8:2::10 -n 1',
  'PC1> tracert 2001:db8:2::10',
]);
walk('nat64', 'wylaczone', [
  'PC1> curl http://www.ipv4.lab/',
  'DNS64> echo "dns64 64:ff9b::/96 { clients { any; }; };" | sudo tee -a /etc/bind/named.conf.options',
  'PC1> nslookup -type=AAAA www.ipv4.lab',
  'PC1> curl http://www.ipv4.lab/',
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# nat64 prefix 64:ff9b::/96 pool 192.0.2.1',
  'R1(config)# end',
  'PC1> curl http://www.ipv4.lab/',
  'R1# show nat64',
  'PC1> ping 64:ff9b::192.0.2.80 -n 1',
]);
walk('security', 'bez-ochrony', [
  'PC1> ipconfig /renew',
  'PC1> ipconfig',
  'SW1> enable',
  'SW1# configure terminal',
  'SW1(config)# ip dhcp snooping',
  'SW1(config)# interface GigabitEthernet0/8',
  'SW1(config-if)# ip dhcp snooping trust',
  'SW1(config-if)# end',
  'PC1> ipconfig /release',
  'PC1> ipconfig /renew',
  'SW1# show port-security',
  'SW1# clear mac address-table',
  'SW1# configure terminal',
  'SW1(config)# interface GigabitEthernet0/3',
  'SW1(config-if)# switchport port-security maximum 1',
  'PC3> ping 192.168.1.1 -n 1',
  'PC4> ping 192.168.1.1 -n 1',
  'SW1(config-if)# interface GigabitEthernet0/4',
  'SW1(config-if)# dot1x port-control auto',
  'SW1(config-if)# exit',
  'GOSC> ping -c 1 192.168.1.1',
  'GOSC> nmcli connection modify GigabitEthernet0/0 802-1x.eap md5 802-1x.identity gosc 802-1x.password Wifi2026',
  'GOSC> nmcli connection up GigabitEthernet0/0',
  'GOSC> ping -c 1 192.168.1.1',
  'SW1(config)# ip verify source',
  'GOSC> ping -c 1 192.168.1.1',
  'GOSC> ip link',
  'SW1(config)# ip source binding {MAC:GOSC} 192.168.1.40 interface GigabitEthernet0/4',
  'GOSC> ping -c 1 192.168.1.1',
]);
walk('segmentacja', 'start', [
  '!kabel SW-U:GigabitEthernet0/8 SW-N:GigabitEthernet0/8',
  'PC-U1.1> netsh interface ip set address GigabitEthernet0/0 static 192.168.1.11 255.255.255.0',
  'PC-U2.1> netsh interface ip set address GigabitEthernet0/0 static 192.168.1.12 255.255.255.0',
  'PC-N.1> netsh interface ip set address GigabitEthernet0/0 static 192.168.1.21 255.255.255.0',
  'SRV-DZIENNIK> sudo ip addr add 192.168.1.50/24 dev GigabitEthernet0/0',
  'PC-U1.1> ping 192.168.1.12 -n 1',
  'PC-U1.1> curl http://192.168.1.50/',
  'PC-U1.1> ping 192.168.1.21 -n 1',
  '!usun-kabel SW-U SW-N',
  'PC-U1.1> ping 192.168.1.21 -n 1',
  '!router R1',
  '!kabel SW-U:GigabitEthernet0/8 R1:GigabitEthernet0/0',
  '!kabel SW-N:GigabitEthernet0/8 R1:GigabitEthernet0/1',
  'R1> enable',
  'R1# configure terminal',
  'R1(config)# interface GigabitEthernet0/0',
  'R1(config-if)# ip address 192.168.1.1 255.255.255.128',
  'R1(config-if)# no shutdown',
  'R1(config-if)# interface GigabitEthernet0/1',
  'R1(config-if)# ip address 192.168.1.129 255.255.255.128',
  'R1(config-if)# no shutdown',
  'R1(config-if)# end',
  'PC-U1.1> netsh interface ip set address GigabitEthernet0/0 static 192.168.1.11 255.255.255.128 192.168.1.1',
  'PC-U2.1> netsh interface ip set address GigabitEthernet0/0 static 192.168.1.12 255.255.255.128 192.168.1.1',
  'PC-N.1> netsh interface ip set address GigabitEthernet0/0 static 192.168.1.149 255.255.255.128 192.168.1.129',
  'SRV-DZIENNIK> sudo ip addr flush dev GigabitEthernet0/0',
  'SRV-DZIENNIK> sudo ip addr add 192.168.1.178/25 dev GigabitEthernet0/0',
  'SRV-DZIENNIK> sudo ip route add default via 192.168.1.129',
  'PC-U1.1> ping 192.168.1.149 -n 1',
  'PC-U1.1> curl http://192.168.1.178/',
]);
console.log(`\n${fails ? `NIEPOWODZENIA: ${fails}` : 'wszystko OK'}`);
process.exitCode = fails ? 1 : 0;
