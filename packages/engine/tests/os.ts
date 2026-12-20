// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Testy trybów systemu (Windows / Linux): polecenia wpisywane w terminalu (strict), ich wyniki i skutki w modelu.
// Uruchomienie z katalogu projektu:  npx tsx tests/os.ts
import { buildScenarioChecked, loadAllScenarios, scenarioById } from '../src/scenarios';
import { Sim, SimEvent } from '../src/engine';
import { runCommand, CliActions, prompt, completeCommand, saveFile, loadTerminals } from '../src/cli';

const [SCENARIOS] = await Promise.all([loadAllScenarios(), loadTerminals()]);

const noAct = new Proxy({}, { get: () => () => {} }) as unknown as CliActions;
import { Network } from '../src/model';
import { startHttp } from '../src/apps';
import { PackSet, packSet } from '../src/packs';

const idRef = { current: 1 };
let t = 0;
let fails = 0;
const expect = (ok: boolean, what: string) => {
  if (!ok) fails++;
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${what}`);
};

function session(net: Network, packs: PackSet) {
  const events: SimEvent[] = [];
  const exec = (devName: string, line: string, strict = true) => {
    const d = net.devices.find((x) => x.name === devName)!;
    const jobs: ((s: Sim) => void)[] = [];
    const act: CliActions = {
      ping: (dd, h, n, v) => jobs.push((s) => s.startPing(dd, h, n, v)),
      trace: (dd, h, v) => jobs.push((s) => s.startTrace(dd, h, v)),
      dhcp: (dd) => jobs.push((s) => s.startDhcp(dd)),
      autoconf: (dd) => jobs.push((s) => s.startAutoconf(dd)),
      dot1x: () => {},
      dot1xOff: () => {},
      lookup: (dd, n, ty) => jobs.push((s) => s.startLookup(dd, n, ty)),
      http: (dd, h, p, sec, v) => jobs.push((s) => startHttp(s, dd, h, p, sec, v)),
      ftp: () => {},
      mailSend: () => {},
      mailCheck: () => {},
      ntp: () => {},
      print: () => {},
      tcpSend: () => {},
      udpSend: () => {},
      routing: (dd) => jobs.push((s) => s.startRouting(dd)),
    };
    const pr = prompt(d);
    const r = runCommand(net, d, line, act, packs, strict);
    const out = r.lines.map((l) => ({ os: '[ROT] ', err: '', hint: 'ⓘ ', tip: '', out: '' })[l.kind] + l.text);
    if (jobs.length) {
      const s = new Sim(net, t, 0, idRef);
      s.packs = packs;
      jobs.forEach((j) => j(s));
      s.runAll();
      events.push(...s.events);
      t = Math.ceil(s.endTime);
      out.push(...s.outputs.filter((o) => o.dev === d.id).map((o) => (o.kind === 'out' ? '' : `[${o.kind}] `) + o.text));
    }
    console.log(`${pr} ${line}\n  ` + out.join('\n  '));
    return { r, text: out.join('\n') };
  };
  return { exec, events };
}

const start = (id: string, variant?: string) => {
  const sc = scenarioById(id);
  const { net, warnings } = buildScenarioChecked(id, variant);
  if (warnings.length) console.log('  OSTRZEŻENIA:', warnings);
  return { net, s: session(net, packSet(sc.packs)), dev: (n: string) => net.devices.find((x) => x.name === n)! };
};

// ---------- Windows: konfiguracja komputerów z zestawu usterek ----------
console.log('\n========== Okienka – usterki-hosty / zgłoszenie 1 ==========');
{
  const { s, dev } = start('usterki-hosty', 'zgloszenie-1');
  s.exec('PC1', 'os okienka');
  s.exec('PC1', 'ipconfig');
  s.exec('PC1', 'ipconfig /all');
  s.exec('PC1', 'ipconfig /xyz');
  s.exec('PC1', 'ipconfg');
  s.exec('PC1', 'show ip');
  s.exec('PC1', 'ip add 192.168.1.11/24 dev GigabitEthernet0/0');
  s.exec('PC1', 'ping 192.168.2.10 -n 1');
  s.exec('PC1', 'route print');
  s.exec('PC1', 'route add 10.0.0.0 mask 255.0.0.0 192.168.1.1');
  s.exec('PC1', 'route add 0.0.0.0 mask 0.0.0.0 192.168.1.1');
  const r = s.exec('PC1', 'ping 192.168.2.10 -n 1');
  expect(/odpowiedź od 192\.168\.2\.10/.test(r.text), 'PC1 (Okienka): po route add ping działa');
  s.exec('PC4', 'os okienka');
  s.exec('PC4', 'netsh interface ip set address "Ethernet" static 192.168.1.14 255.255.255.0 192.168.1.1');
  s.exec('PC4', 'netsh interface ip set address GigabitEthernet0/0 static 192.168.1.14 255.255.255.0 192.168.1.1');
  expect(dev('PC4').ifaces[0].mask === '255.255.255.0', 'PC4: netsh ustawił maskę /24');
  s.exec('PC4', 'ping -t 192.168.2.10');
  s.exec('PC4', 'ping 192.168.2.10 -n 1');
  s.exec('PC4', 'tracert 192.168.2.10');
  s.exec('PC4', 'arp -a');
  s.exec('PC4', 'arp -d');
  s.exec('PC4', 'hostname');
  s.exec('PC4', 'netsh interface set interface GigabitEthernet0/0 admin=disabled');
  s.exec('PC4', 'ipconfig');
  s.exec('PC4', 'netsh interface set interface GigabitEthernet0/0 admin=enabled');
  expect(dev('PC4').ifaces[0].up, 'PC4: karta włączona przez netsh');
  // okno (GUI) nadal działa poleceniami symulatora
  s.exec('PC4', 'ip add 192.168.1.15/24 dev GigabitEthernet0/0', false);
  expect(dev('PC4').ifaces[0].ip === '192.168.1.15', 'PC4: polecenie z okna (symulator) działa w trybie Okienka');
}

// ---------- Windows: DHCP ----------
console.log('\n========== Okienka – DHCP ==========');
{
  const { s, dev } = start('dhcp');
  s.exec('PC1', 'os okienka');
  s.exec('PC1', 'ipconfig /release');
  s.exec('PC1', 'ipconfig /renew');
  expect(!!dev('PC1').ifaces[0].ip, 'PC1: ipconfig /renew pobrał adres');
  s.exec('PC1', 'ipconfig');
  s.exec('PC1', 'ipconfig /release');
  expect(!dev('PC1').ifaces[0].ip, 'PC1: ipconfig /release zwolnił adres');
  s.exec('PC1', 'ipconfig /release');
}

// ---------- Linux: DNS z usterkami ----------
console.log('\n========== Pingwinek – usterki-dns / zgłoszenie 2 ==========');
{
  const { s, dev } = start('usterki-dns', 'zgloszenie-2');
  // serwer DNS – poprawki jak w kluczu (w trybie symulatora)
  s.exec('SRV-DNS', 'sudo ip route add default via 192.168.2.1');
  s.exec('SRV-DNS', 'cat /etc/bind/db.szkola.lab');
  s.exec('SRV-DNS', 'echo "www IN A 192.168.2.80" | sudo tee -a /etc/bind/db.szkola.lab');
  expect(
    dev('SRV-DNS').records.some((r) => r.name === 'www.szkola.lab' && r.value === '192.168.2.80'),
    'SRV-DNS: rekord dopisany do pliku strefy',
  );
  s.exec('PC2', 'os pingwinek');
  s.exec('PC2', 'cat /etc/resolv.conf');
  s.exec('PC2', 'echo "nameserver 192.168.2.53" > /etc/resolv.conf');
  s.exec('PC2', 'sudo echo "nameserver 192.168.2.53" > /etc/resolv.conf');
  s.exec('PC2', 'echo "nameserver 192.168.2.53" | sudo tee /etc/resolv.conf');
  expect(dev('PC2').dns === '192.168.2.53', 'PC2: DNS ustawiony przez sudo tee');
  const r = s.exec('PC2', 'curl http://www.szkola.lab/');
  expect(/200 OK/.test(r.text), 'PC2 (Pingwinek): curl otwiera stronę po nazwie');
  s.exec('PC3', 'os pingwinek');
  s.exec('PC3', 'cat /etc/hosts');
  s.exec('PC3', 'nslookup www.szkola.lab');
  s.exec('PC3', 'dig www.szkola.lab AAAA');
  s.exec('PC3', 'host www.szkola.lab');
  s.exec('PC3', 'hosts del www.szkola.lab');
  s.exec('PC3', "sed -i '/www.szkola.lab/d' /etc/hosts");
  s.exec('PC3', "sudo sed -i '/www.szkola.lab/d' /etc/hosts");
  const r3 = s.exec('PC3', 'curl www.szkola.lab');
  expect(/200 OK/.test(r3.text), 'PC3 (Pingwinek): po usunięciu wpisu hosts strona działa');
  s.exec('PC3', 'echo "192.168.2.80 intranet.szkola.lab" | sudo tee -a /etc/hosts');
  expect(
    dev('PC3').hosts.some((h) => h.name === 'intranet.szkola.lab'),
    'PC3: wpis hosts dopisany przez tee -a',
  );
  s.exec('PC1', 'os okienka');
  s.exec('PC1', 'type C:\\Windows\\System32\\drivers\\etc\\hosts');
  s.exec('PC1', 'nslookup -type=AAAA www.szkola.lab');
  s.exec('PC1', 'ipconfig /displaydns');
  s.exec('PC1', 'curl http://www.szkola.lab/');
  s.exec('PC1', 'ipconfig /displaydns');
  s.exec('PC1', 'ipconfig /flushdns');
}

// ---------- Linux: adresacja i trasy ----------
console.log('\n========== Pingwinek – usterki-hosty / zgłoszenie 2 ==========');
{
  const { s, dev } = start('usterki-hosty', 'zgloszenie-2');
  s.exec('SRV-WWW', 'sudo ip route add default via 192.168.2.1');
  s.exec('PC1', 'os pingwinek');
  s.exec('PC1', 'ip a');
  s.exec('PC1', 'ip link set GigabitEthernet0/0 up');
  s.exec('PC1', 'sudo ip link set GigabitEthernet0/0 up');
  expect(dev('PC1').ifaces[0].up, 'PC1 (Pingwinek): sudo ip link set GigabitEthernet0/0 up');
  s.exec('PC1', 'ip route');
  s.exec('PC1', 'ping 192.168.2.10');
  s.exec('PC3', 'os linux');
  s.exec('PC3', 'ip addr');
  s.exec('PC3', 'sudo ip addr flush dev GigabitEthernet0/0');
  s.exec('PC3', 'sudo ip addr add 192.168.1.13/24 dev GigabitEthernet0/0');
  s.exec('PC3', 'sudo ip route add default via 192.168.1.1');
  const r = s.exec('PC3', 'ping -c 1 192.168.2.10');
  expect(/odpowiedź od 192\.168\.2\.10/.test(r.text), 'PC3 (Pingwinek): po ip addr/route ping działa');
  s.exec('PC3', 'ip neigh');
  s.exec('PC3', 'traceroute 192.168.2.10');
  s.exec('PC3', 'route add default via 192.168.1.1');
  s.exec('PC3', 'ipconfig');
  s.exec('PC3', 'sudo ip route add 10.0.0.0/8 via 192.168.1.1');
  s.exec('PC3', 'help');
  s.exec('PC3', 'help ip');
  s.exec('PC3', 'os symulator');
  s.exec('PC3', 'show ip');
  expect(dev('PC3').os === 'linux', 'PC3: trybu symulatora już nie ma');
}

// ---------- domyślne systemy ----------
console.log('\n========== domyślne systemy ==========');
{
  const { net } = start('usterki-hosty', 'sprawny');
  expect(
    net.devices.filter((d) => d.type === 'pc').every((d) => d.os === 'windows'),
    'komputery domyślnie: Okienka',
  );
  expect(
    net.devices.filter((d) => d.type === 'server').every((d) => d.os === 'linux'),
    'serwery: Pingwinek',
  );
}

// ---------- narzędzia: WWW, FTP, NTP (komputer Windows i Linux) ----------
console.log('\n========== narzędzia komputera ==========');
{
  const { s, dev } = start('services');
  const pcs = s.exec;
  const pcName = dev('PC1') ? 'PC1' : '';
  void pcName;
  pcs('PC1', 'curl http://www.szkola.lab/plan');
  pcs('PC1', 'curl https://www.szkola.lab/');
  pcs('PC1', 'curl ftp://ftp.szkola.lab/zadanie.txt');
  pcs('PC1', 'curl ftp://uczen:haslo123@ftp.szkola.lab/');
  pcs('PC1', 'curl -u uczen:haslo123 ftp://ftp.szkola.lab/zadanie.txt');
  pcs('PC1', 'w32tm /resync');
  pcs('PC1', 'w32tm /config /manualpeerlist:ntp.szkola.lab /syncfromflags:manual /update');
  pcs('PC1', 'w32tm /resync');
  expect(dev('PC1').ntpPeer === 'ntp.szkola.lab', 'PC1 (Okienka): w32tm zapamiętał serwer czasu');
  pcs('PC1', 'w32tm /query /status');
  pcs('PC1', 'echo 192.168.1.99 test.szkola.lab >> C:\\Windows\\System32\\drivers\\etc\\hosts');
  expect(
    dev('PC1').hosts.some((h) => h.name === 'test.szkola.lab'),
    'PC1 (Okienka): echo >> hosts',
  );
  pcs('PC1', 'echo. > C:\\Windows\\System32\\drivers\\etc\\hosts');
  expect(dev('PC1').hosts.length === 0, 'PC1 (Okienka): echo. > hosts czyści plik');
  pcs('PC1', 'mail check');
  pcs('PC1', 'http www.szkola.lab');
  pcs('PC1', 'netsh interface ipv6 set interface GigabitEthernet0/0 routerdiscovery=enabled');
  pcs('PC1', 'netsh interface ipv6 delete neighbors');
  expect(dev('PC1').nd.length === 0, 'PC1 (Okienka): netsh interface ipv6 delete neighbors czyści sąsiadów IPv6');
  pcs('PC1', 'dir');
  pcs('PC1', 'os linux');
  pcs('PC1', 'wget --user=uczen --password=haslo123 ftp://ftp.szkola.lab/zadanie.txt');
  pcs('PC1', 'ntpdate ntp.szkola.lab');
  pcs('PC1', 'sudo ntpdate ntp.szkola.lab');
  pcs('PC1', 'timedatectl');
  pcs('PC1', 'nc 192.168.1.10 9');
  pcs('PC1', 'head -c 1200 /dev/zero | nc -u 192.168.1.10 9');
  pcs('PC1', 'echo "ala ma kota" | nc 192.168.1.10 9');
  pcs('PC1', 'lp -h 192.168.1.50 referat.pdf');
  pcs('PC1', 'sudo sysctl -w net.ipv6.conf.GigabitEthernet0/0.autoconf=1');
  pcs('PC1', 'sudo tc qdisc add dev GigabitEthernet0/0 root netem loss 20%');
  pcs('PC1', 'tc qdisc show');
  pcs('PC1', 'nmcli connection modify GigabitEthernet0/0 802-1x.eap md5 802-1x.identity gosc 802-1x.password Wifi2026');
  pcs('PC1', 'nmcli connection up GigabitEthernet0/0');
  pcs('PC1', 'cat /etc/bind/db.szkola.lab');
  pcs('PC1', 'help');
  pcs('PC1', 'sudo hostnamectl set-hostname pc-lab');
  expect(dev('pc-lab')?.type === 'pc' || dev('PC-LAB')?.type === 'pc', 'hostnamectl zmienia nazwę');
}

// ---------- serwer Linux: usługi i pliki ----------
console.log('\n========== serwer Pingwinek ==========');
{
  const { s, dev, net } = start('services');
  const srv = dev('SRV') ? 'SRV' : s && (Object.values(dev) as never[]).length ? 'SRV' : 'SRV';
  void srv;
  const name = (start('services').net.devices.find((d) => d.type === 'server') ?? { name: '' }).name;
  const x = (l: string) => s.exec(name, l);
  x('help');
  x('systemctl status');
  x('systemctl stop vsftpd');
  x('sudo systemctl stop vsftpd');
  expect(!dev(name).services.ftp, 'serwer: systemctl stop vsftpd wyłącza FTP');
  x('sudo systemctl start vsftpd');
  expect(dev(name).services.ftp, 'serwer: systemctl start vsftpd');
  x('sudo a2dismod ssl');
  expect(!dev(name).services.https && dev(name).services.http, 'serwer: a2dismod ssl wyłącza HTTPS');
  x('sudo systemctl restart apache2');
  expect(!dev(name).services.https, 'serwer: restart apache2 bez modułu ssl – HTTPS nadal wyłączony');
  x('sudo a2enmod ssl');
  x('systemctl status apache2');
  x('service ftp on');
  x('sudo service bind9 restart');
  x('ls /var/www/html');
  x('cat /var/www/html/index.html');
  x('echo "Sekretariat: pokój 12" | sudo tee /var/www/html/kontakt');
  expect(
    dev(name).web.some((w) => w.path === '/kontakt'),
    'serwer: strona zapisana przez tee',
  );
  x('sudo rm /var/www/html/kontakt');
  expect(!dev(name).web.some((w) => w.path === '/kontakt'), 'serwer: rm usuwa stronę');
  x('echo "Adresacja IPv6" | sudo tee /srv/ftp/notatki.txt');
  x('ls /srv/ftp');
  x('ls /etc/bind');
  x('cat /etc/bind/db.szkola.lab');
  x('echo "@ IN MX 10 mail" | sudo tee -a /etc/bind/db.szkola.lab');
  x('echo "zly IN CNAME www" | sudo tee -a /etc/bind/db.szkola.lab');
  x("sudo sed -i '/^www/d' /etc/bind/db.szkola.lab");
  x('cat /etc/bind/db.szkola.lab');
  x('sudo useradd -m nauczyciel');
  x('echo "nauczyciel:tajne1" | sudo chpasswd');
  expect(
    dev(name).users.some((u) => u.name === 'nauczyciel' && u.pass === 'tajne1'),
    'serwer: useradd + chpasswd',
  );
  x('cat /etc/passwd');
  x('sudo userdel -r nauczyciel');
  x('sudo openssl req -x509 -newkey rsa:2048 -nodes -subj "/CN=intranet.szkola.lab" -keyout /etc/ssl/private/serwer.key -out /etc/ssl/certs/serwer.crt');
  expect(dev(name).certName === 'intranet.szkola.lab', 'serwer: openssl req ustawia certyfikat');
  x('openssl x509 -in /etc/ssl/certs/serwer.crt -noout -subject');
  // układ katalogów: cd, pwd, ścieżki względne, atrapy i katalogi tylko dla administratora
  x('cd /var/www/html');
  expect(prompt(dev(name)).endsWith(':/var/www/html$'), 'katalogi: cd zmienia znak zachęty');
  expect(x('pwd').text.includes('/var/www/html'), 'katalogi: pwd pokazuje bieżący katalog');
  expect(x('cat index.html').text.includes('Witaj'), 'katalogi: cat ze ścieżką względną');
  x('cd ../../../usr');
  expect(x('ls').text.includes('atrapa:'), 'katalogi: /usr to atrapa');
  expect(!!x('cd /root').r.error && x('sudo ls /root').r.error === false, 'katalogi: /root tylko przez sudo');
  expect(!!x('cd /etc/hosts').r.error, 'katalogi: cd do pliku to błąd');
  x('cd');
  expect(prompt(dev(name)).endsWith(':~$'), 'katalogi: samo cd wraca do katalogu domowego');
  expect(completeCommand(net, dev(name), 'cd /va').line === 'cd /var/', 'katalogi: Tab uzupełnia katalog z ukośnikiem');
  // edytor plików: nano otwiera plik, zapis przechodzi przez walidację jak sudo tee
  expect(x('nano /etc/hosts').r.edit?.writable === false, 'nano: bez sudo tylko do odczytu');
  expect(x('sudo nano /var/www/html/index.html').r.edit?.writable === true, 'nano: z sudo do zapisu');
  const saved = saveFile(net, dev(name), '/var/www/html/index.html', 'Strona z edytora\n', true, noAct, packSet(scenarioById('services').packs));
  expect(!saved.error && dev(name).web.some((w) => w.path === '/' && w.body === 'Strona z edytora'), 'nano: zapis zmienia stronę');
  x('echo "lab.local" | sudo tee /etc/mailname');
  x('os okienka');
  x('dns-record add a.szkola.lab A 1.2.3.4');
}

console.log('\n========== serwer DHCP (Pingwinek) ==========');
{
  const { s, net } = start('relay');
  const srv = net.devices.find((d) => d.type === 'server' && d.pools.length);
  if (srv) {
    const x = (l: string) => s.exec(srv.name, l);
    x('cat /etc/dhcp/dhcpd.conf');
    x('sudo sed -i "s/range \\S* /range 192.168.1.120 /" /etc/dhcp/dhcpd.conf');
    x('cat /etc/dhcp/dhcpd.conf');
    x('echo "subnet 10.0.0.0 netmask 255.0.0.0 { range 10.0.0.10 10.0.0.20; }" | sudo tee -a /etc/dhcp/dhcpd.conf');
  } else console.log('  (scenariusz dhcp bez serwera – DHCP na routerze)');
}

// ---------- uzupełnianie Tab w trybach systemu ----------
console.log('\n========== Tab ==========');
{
  const { net, dev } = start('usterki-hosty', 'sprawny');
  const pc = dev('PC1');
  pc.os = 'windows';
  const c1 = completeCommand(net, pc, 'ipc', packSet(['ipv4']));
  expect(c1.line === 'ipconfig ', `Okienka: „ipc” → „${c1.line}”`);
  const c2 = completeCommand(net, pc, 'ipconfig /', packSet(['ipv4']));
  console.log('   ipconfig / →', c2.options.join(' '));
  pc.os = 'linux';
  const c3 = completeCommand(net, pc, 'ip ', packSet(['ipv4']));
  console.log('   ip  →', c3.options.join(' '));
  const c4 = completeCommand(net, pc, 'tracer', packSet(['ipv4']));
  expect(c4.line === 'traceroute ', `Pingwinek: „tracer” → „${c4.line}”`);
}

// ---------- konfiguracja i scenariusze ----------
console.log('\n========== show config i scenariusze ==========');
{
  const { s } = start('usterki-hosty', 'sprawny');
  s.exec('PC1', 'os linux');
  s.exec('PC2', 'os okienka');
  const c = s.exec('PC2', 'show config', false);
  expect(/os okienka/.test(c.text), 'show config zapisuje tryb systemu');
  let bad = 0;
  for (const sc of SCENARIOS)
    for (const v of sc.variants ?? [{ id: undefined as unknown as string }]) {
      const { warnings } = buildScenarioChecked(sc.id, v.id);
      if (warnings.length) {
        bad++;
        console.log('  OSTRZEŻENIA', sc.id, v.id, warnings);
      }
    }
  expect(bad === 0, 'wszystkie scenariusze budują się bez ostrzeżeń');
}

console.log(`\n${fails ? `NIEPOWODZENIA: ${fails}` : 'wszystko OK'}`);
process.exitCode = fails ? 1 : 0;
