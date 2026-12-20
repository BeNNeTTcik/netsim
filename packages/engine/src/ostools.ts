// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Narzędzia trybów systemu: pobieranie (curl, wget), czas (w32tm, ntpdate), transport (nc), 802.1X (nmcli),
// drukowanie (lp), straty na łączu (tc), IPv6 SLAAC (sysctl, netsh), pliki konfiguracyjne i usługi serwera Linux
// (systemctl, /etc/bind, /etc/dhcp, /var/www/html, /srv/ftp, konta). Składnia wzorowana na znanych narzędziach,
// opisy i komunikaty są własne. Każda zmiana przechodzi przez polecenie symulatora (callback `sim`) – ta sama walidacja.

import { isSlupki, simToSlupki } from './slupki';
import type { CliLine, CliResult, CmdDoc, EditFile } from './cli';
import { Device, DhcpPool, ServiceName, fam, isIp, linkAt, maskToPrefix, prefixToMask } from './model';
import { PACKS, PackId, serviceEnabled } from './packs';
import { NEED_ROOT, OsCtx, cols, dotted, e, ifaceArg, o, plural, res, simLines, suggest, tip, tokens } from './osutil';
import { HOME, cwdOf, dummyNote, isDir, isDummyFile, listDir, resolvePath, zoneOf, zones } from './linuxfs';

type Os = 'windows' | 'linux';
const PC: Device['type'][] = ['pc'];
const SRV: Device['type'][] = ['server'];
const BOTH: Device['type'][] = ['pc', 'server'];

// ---------- dokumentacja (help, Tab) ----------

/** zegar urządzenia w układzie „etykieta ----: wartość” (z polecenia symulatora show clock) */
function clockRows(c: OsCtx): [string, string][] {
  return c
    .sim('show clock')
    .lines.map((l) => /^([^:]+): (.*)$/.exec(l.text))
    .filter((m) => m !== null)
    .map((m): [string, string] => [m[1], m[2]]);
}

export const WIN_TOOL_DOCS: CmdDoc[] = [
  {
    verb: 'curl',
    for: PC,
    pack: ['web', 'ftp'],
    syntax: [
      'curl http://<host>/<ścieżka>',
      'curl https://<host>/<ścieżka>',
      'curl ftp://<login>:<hasło>@<host>/<plik>',
      'curl -u <login>:<hasło> ftp://<host>/',
    ],
    about: [
      'strona WWW przesłana otwartym tekstem (HTTP).',
      'strona WWW w szyfrowanym połączeniu (HTTPS).',
      'plik z FTP – login i hasło wpisane w adresie.',
      'spis plików na serwerze FTP – login i hasło po -u.',
    ],
    text: 'Otwiera stronę WWW albo pobiera plik z serwera FTP i pokazuje, co przyszło. Gdy adres FTP kończy się „/”, dostaniesz spis plików.',
    examples: ['curl http://www.szkola.lab/', 'curl ftp://uczen:haslo123@ftp.szkola.lab/zadanie.txt'],
  },
  {
    verb: 'w32tm',
    for: PC,
    pack: 'ntp',
    syntax: ['w32tm /config /manualpeerlist:<serwer> /syncfromflags:manual /update', 'w32tm /resync', 'w32tm /query /status'],
    about: ['wskazanie serwera czasu.', 'porównanie i poprawienie zegara teraz.', 'skąd komputer bierze czas i o ile się różni.'],
    text: 'Ustawia, z którym serwerem czasu (NTP) komputer porównuje zegar, wymusza porównanie i pokazuje, jak zegar wypadł.',
    examples: ['w32tm /config /manualpeerlist:ntp.szkola.lab /syncfromflags:manual /update', 'w32tm /resync'],
  },
  {
    verb: 'echo',
    for: PC,
    pack: 'dns',
    syntax: ['echo <adres> <nazwa> >> C:\\Windows\\System32\\drivers\\etc\\hosts', 'echo. > C:\\Windows\\System32\\drivers\\etc\\hosts'],
    about: ['nowa nazwa dopisana na koniec pliku hosts.', 'plik hosts bez żadnych wpisów.'],
    text: 'Zapisuje tekst do pliku hosts: „>>” dokleja wiersz na końcu, „>” kasuje stary plik i zapisuje nowy. „echo.” zapisuje pusty wiersz.',
    examples: ['echo 192.168.2.80 www.szkola.lab >> C:\\Windows\\System32\\drivers\\etc\\hosts'],
  },
  {
    verb: 'dir',
    for: PC,
    syntax: ['dir'],
    about: ['pliki ucznia na tym komputerze.'],
    text: 'Spis plików, które komputer ma u siebie – np. ściągniętych z FTP.',
    examples: ['dir'],
  },
  {
    verb: 'time',
    for: PC,
    syntax: ['time /t', 'date /t'],
    about: ['godzina na zegarze komputera.', 'dzień na zegarze komputera.'],
    text: 'Pokazuje, co wskazuje zegar komputera (zegar ustawia synchronizacja NTP).',
    examples: ['time /t'],
  },
];

export const LINUX_TOOL_DOCS: CmdDoc[] = [
  {
    verb: 'curl',
    for: PC,
    pack: ['web', 'ftp'],
    syntax: [
      'curl http://<host>/<ścieżka>',
      'curl https://<host>/<ścieżka>',
      'curl ftp://<login>:<hasło>@<host>/<plik>',
      'curl -u <login>:<hasło> ftp://<host>/',
    ],
    about: [
      'strona WWW przesłana otwartym tekstem (HTTP).',
      'strona WWW w szyfrowanym połączeniu (HTTPS).',
      'plik z FTP – login i hasło wpisane w adresie.',
      'spis plików na serwerze FTP – login i hasło po -u.',
    ],
    text: 'Otwiera stronę WWW albo pobiera plik z serwera FTP i pokazuje, co przyszło. Gdy adres FTP kończy się „/”, dostaniesz spis plików.',
    examples: ['curl http://www.szkola.lab/', 'curl ftp://uczen:haslo123@ftp.szkola.lab/zadanie.txt'],
  },
  {
    verb: 'wget',
    for: PC,
    pack: ['web', 'ftp'],
    syntax: ['wget <adres URL>', 'wget --user=<login> --password=<hasło> ftp://<host>/<plik>'],
    about: ['plik spod podanego adresu.', 'plik z FTP – login i hasło w opcjach.'],
    text: 'Ściąga plik ze strony WWW albo z serwera FTP.',
    examples: ['wget ftp://uczen:haslo123@ftp.szkola.lab/zadanie.txt'],
  },
  {
    verb: 'ntpdate',
    for: BOTH,
    pack: 'ntp',
    syntax: ['ntpdate <serwer>'],
    about: ['zegar poprawiony według serwera czasu.'],
    text: 'Pyta serwer czasu (NTP), która jest godzina, i od razu poprawia zegar komputera. Tylko przez sudo.',
    examples: ['sudo ntpdate ntp.szkola.lab'],
  },
  {
    verb: 'timedatectl',
    for: BOTH,
    syntax: ['timedatectl [status]', 'date'],
    about: ['zegar komputera i jego odchyłka.', 'dzień i godzina na zegarze.'],
    text: 'Pokazuje, co wskazuje zegar komputera i o ile różni się od wzorca.',
    examples: ['timedatectl'],
  },
  {
    verb: 'nc',
    for: BOTH,
    pack: 'transport',
    syntax: ['nc <host> <port>', 'nc -u <host> <port>', 'head -c <bajty> /dev/zero | nc [-u] <host> <port>', 'echo "<tekst>" | nc <host> <port>'],
    about: [
      'dane przez TCP – odbiorca potwierdza, co dostał.',
      'dane przez UDP – bez potwierdzeń.',
      'tyle bajtów danych testowych, ile podasz.',
      'wpisany tekst jako dane.',
    ],
    text: 'Wysyła dane do wskazanego portu innego komputera – przez TCP (z potwierdzeniami) albo UDP (-u, bez potwierdzeń). Ilość danych ustalasz przez head -c.',
    examples: ['head -c 4000 /dev/zero | nc 192.168.1.10 9', 'nc -u 192.168.1.10 9'],
  },
  {
    verb: 'nmcli',
    for: BOTH,
    pack: 'security',
    syntax: [
      'nmcli connection modify <if> 802-1x.eap md5 802-1x.identity <login> 802-1x.password <hasło>',
      'nmcli connection up <if>',
      'nmcli connection down <if>',
      'nmcli device status',
    ],
    about: [
      'login i hasło do logowania na porcie (EAP-MD5).',
      'włączenie połączenia i logowanie na porcie.',
      'wyłączenie połączenia i wylogowanie.',
      'podgląd kart i ich połączeń.',
    ],
    text: 'Zapisuje login i hasło, którymi karta loguje się na porcie przełącznika (802.1X), i włącza albo wyłącza połączenie – włączenie rozpoczyna logowanie.',
    examples: [
      'nmcli connection modify GigabitEthernet0/0 802-1x.eap md5 802-1x.identity gosc 802-1x.password Wifi2026',
      'nmcli connection up GigabitEthernet0/0',
    ],
  },
  {
    verb: 'sysctl',
    for: BOTH,
    pack: 'ipv6',
    syntax: ['sysctl net.ipv6.conf.<if>.autoconf', 'sysctl -w net.ipv6.conf.<if>.autoconf=1 | 0'],
    about: ['czy SLAAC na karcie jest włączony.', 'włączenie (1) albo wyłączenie (0) SLAAC.'],
    text: 'Odczytuje i zmienia przełącznik, od którego zależy, czy karta sama buduje adres IPv6 z ogłoszeń routera (SLAAC). Zmiana – przez sudo.',
    examples: ['sudo sysctl -w net.ipv6.conf.GigabitEthernet0/0.autoconf=1'],
  },
  {
    verb: 'lp',
    for: PC,
    pack: 'print',
    syntax: ['lp -h <adres drukarki> <plik>'],
    about: ['dokument wysłany do drukarki o podanym adresie.'],
    text: 'Wysyła dokument do drukarki sieciowej (protokół IPP, port TCP 631).',
    examples: ['lp -h 192.168.1.50 referat.pdf'],
  },
  {
    verb: 'tc',
    for: BOTH,
    pack: 'transport',
    syntax: ['tc qdisc add dev <if> root netem loss <n>%', 'tc qdisc del dev <if> root', 'tc qdisc show'],
    about: ['ginie średnio <n>% ramek.', 'łącze znów bez strat.', 'czy i ile ramek ginie.'],
    text: 'Celowo psuje łącze karty: część ramek ginie po drodze. Pozwala zobaczyć, jak TCP i UDP radzą sobie ze stratami. Zmiana – przez sudo.',
    examples: ['sudo tc qdisc add dev GigabitEthernet0/0 root netem loss 20%'],
  },
  {
    verb: 'hostnamectl',
    for: BOTH,
    syntax: ['hostnamectl', 'hostnamectl set-hostname <nazwa>'],
    about: ['obecna nazwa komputera.', 'nowa nazwa komputera.'],
    text: 'Pokazuje i zmienia nazwę komputera. Zmiana – przez sudo.',
    examples: ['sudo hostnamectl set-hostname pc-biuro'],
  },
  {
    verb: 'cat',
    for: BOTH,
    syntax: ['cat <plik>'],
    about: ['treść pliku na ekranie.'],
    text: 'Wypisuje treść pliku tekstowego, np. /etc/resolv.conf albo /etc/hosts; na serwerze także plików usług (strefa DNS, dhcpd.conf, strony, pliki FTP). Ścieżka może być względna, np. cat hosts w katalogu /etc.',
    examples: ['cat /etc/resolv.conf', 'cat /etc/bind/db.szkola.lab'],
  },
  {
    verb: 'echo',
    for: BOTH,
    syntax: ['echo "<tekst>" | sudo tee <plik>', 'echo "<tekst>" | sudo tee -a <plik>', 'echo "<login>:<hasło>" | sudo chpasswd'],
    about: ['plik z nową treścią (stara znika).', 'nowy wiersz na końcu pliku.', 'nowe hasło dla konta.'],
    text: 'Wpisuje tekst do pliku konfiguracyjnego. Pliki systemu należą do administratora, dlatego tekst przekazujesz przez potok do sudo tee (-a – na koniec pliku).',
    examples: ['echo "nameserver 192.168.1.53" | sudo tee /etc/resolv.conf', 'echo "192.168.2.80 www.szkola.lab" | sudo tee -a /etc/hosts'],
  },
  {
    verb: 'sed',
    for: BOTH,
    syntax: ["sed -i '/<tekst>/d' <plik>", "sed -i 's/<stary>/<nowy>/' <plik>"],
    about: ['skasowanie wierszy, w których jest tekst.', 'podmiana tekstu w pliku.'],
    text: 'Poprawia plik bez otwierania edytora: kasuje wiersze z danym tekstem (d) albo podmienia tekst (s). Zapis do pliku (-i) – przez sudo.',
    examples: ["sudo sed -i '/www.szkola.lab/d' /etc/hosts"],
  },
  {
    verb: 'ls',
    for: BOTH,
    syntax: ['ls [<katalog>]', 'ls -a [<katalog>]'],
    about: ['pliki i katalogi (bez nazwy – w bieżącym); katalogi kończą się ukośnikiem /.', 'to samo oraz ./ (ten katalog) i ../ (katalog wyżej).'],
    text: 'Pokazuje, co leży w katalogu. Katalogi usług mają prawdziwą treść (strony w /var/www/html, pliki FTP w /srv/ftp, strefy DNS w /etc/bind). Pozostałe, np. /usr albo /tmp, to atrapy – są w układzie, ale symulator nic w nich nie przechowuje.',
    examples: ['ls', 'ls /', 'ls /var/www/html'],
  },
  {
    verb: 'cd',
    for: BOTH,
    syntax: ['cd <katalog>', 'cd ..', 'cd [~]'],
    about: ['przejście do katalogu (ścieżka od / albo względna).', 'przejście o katalog wyżej.', 'powrót do katalogu domowego.'],
    text: 'Zmienia bieżący katalog terminala – widać go w znaku zachęty (~ to katalog domowy). Polecenia z plikami, np. cat i ls, szukają wtedy ścieżek względnych w tym katalogu.',
    examples: ['cd /etc', 'cd ..', 'cd'],
  },
  {
    verb: 'nano',
    for: BOTH,
    syntax: ['nano <plik>', 'sudo nano <plik>'],
    about: ['plik otwarty w edytorze tylko do odczytu.', 'plik otwarty w edytorze z możliwością zapisu.'],
    text: 'Otwiera plik w edytorze w oknie urządzenia, np. stronę /var/www/html/index.html albo /etc/hosts. Zapis sprawdza składnię tak samo jak sudo tee i od razu zmienia działanie usługi. Pliki systemu zapisuje się tylko przez sudo.',
    examples: ['sudo nano /var/www/html/index.html', 'nano /etc/resolv.conf'],
  },
  {
    verb: 'pwd',
    for: BOTH,
    syntax: ['pwd'],
    about: ['pełna ścieżka bieżącego katalogu.'],
    text: 'Wypisuje pełną ścieżkę katalogu, w którym jest teraz terminal.',
    examples: ['pwd'],
  },
  {
    verb: 'rm',
    for: BOTH,
    syntax: ['rm <plik>'],
    about: ['skasowanie pliku: własnego z katalogu domowego bez sudo, strony WWW albo pliku FTP – przez sudo.'],
    text: 'Kasuje plik. Swoje pliki z katalogu domowego (np. pobrane przez wget) usuwasz sam, a strony WWW i pliki FTP na serwerze – tylko przez sudo.',
    examples: ['sudo rm /var/www/html/plan'],
  },
  {
    verb: 'systemctl',
    for: SRV,
    syntax: [
      'systemctl status [<usługa>]',
      'systemctl start | stop | restart <usługa>',
      'systemctl enable --now | disable --now <usługa>',
      'systemctl list-units --type=service',
    ],
    about: [
      'czy usługi działają (albo jedna usługa).',
      'uruchomienie, zatrzymanie albo ponowne uruchomienie usługi.',
      'usługa włączona albo wyłączona także po restarcie serwera.',
      'spis usług serwera.',
    ],
    text: 'Włącza, wyłącza i sprawdza programy-usługi serwera: apache2 (WWW), bind9 (DNS), isc-dhcp-server (DHCP), vsftpd (FTP), postfix (poczta), chrony (NTP), inetd (discard). Zmiana – przez sudo.',
    examples: ['systemctl status apache2', 'sudo systemctl stop vsftpd', 'sudo systemctl start isc-dhcp-server'],
  },
  {
    verb: 'service',
    for: SRV,
    syntax: ['service <usługa> start | stop | restart | status', 'service --status-all'],
    about: ['sterowanie jedną usługą.', 'czy działają wszystkie usługi.'],
    text: 'Inny zapis tego samego co systemctl – spotykany w starszych instrukcjach.',
    examples: ['sudo service bind9 restart'],
  },
  {
    verb: 'a2enmod',
    for: SRV,
    pack: 'web',
    syntax: ['a2enmod ssl', 'a2dismod ssl'],
    about: ['strony dostępne także przez HTTPS.', 'strony tylko przez HTTP.'],
    text: 'Włącza (a2enmod) albo wyłącza (a2dismod) obsługę HTTPS w serwerze WWW apache2. Tylko przez sudo.',
    examples: ['sudo a2dismod ssl'],
  },
  {
    verb: 'a2dismod',
    for: SRV,
    pack: 'web',
    syntax: ['a2dismod ssl'],
    about: ['strony tylko przez HTTP.'],
    text: 'Wyłącza obsługę HTTPS w serwerze WWW apache2. Tylko przez sudo.',
    examples: ['sudo a2dismod ssl'],
  },
  {
    verb: 'useradd',
    for: SRV,
    pack: ['ftp', 'mail'],
    syntax: ['useradd -m <login>'],
    about: ['nowy użytkownik z własnym katalogiem.'],
    text: 'Tworzy na serwerze nowego użytkownika – może się potem logować do FTP i ma skrzynkę poczty. Hasło nadaje się osobno (chpasswd). Tylko przez sudo.',
    examples: ['sudo useradd -m nauczyciel', 'echo "nauczyciel:tajne1" | sudo chpasswd'],
  },
  {
    verb: 'userdel',
    for: SRV,
    pack: ['ftp', 'mail'],
    syntax: ['userdel [-r] <login>'],
    about: ['skasowanie użytkownika (-r – także jego plików).'],
    text: 'Kasuje użytkownika z serwera – traci dostęp do FTP i poczty. Tylko przez sudo.',
    examples: ['sudo userdel -r nauczyciel'],
  },
  {
    verb: 'openssl',
    for: SRV,
    pack: 'web',
    syntax: [
      'openssl req -x509 -newkey rsa:2048 -nodes -subj "/CN=<nazwa>" -keyout /etc/ssl/private/serwer.key -out /etc/ssl/certs/serwer.crt',
      'openssl x509 -in /etc/ssl/certs/serwer.crt -noout -subject',
    ],
    about: ['nowy certyfikat dla podanej nazwy (CN).', 'na jaką nazwę jest certyfikat.'],
    text: 'Tworzy certyfikat, którym serwer WWW przedstawia się w HTTPS, i pokazuje, na jaką nazwę go wystawiono. Tworzenie – przez sudo.',
    examples: ['sudo openssl req -x509 -newkey rsa:2048 -nodes -subj "/CN=www.szkola.lab" -keyout /etc/ssl/private/serwer.key -out /etc/ssl/certs/serwer.crt'],
  },
];

/** odpowiedniki poleceń symulatora dla narzędzi – do komunikatu „czy chodziło o” */
export const TOOL_HINTS: Record<Os, Record<string, string[]>> = {
  windows: {
    http: ['curl http://<host>/<ścieżka>'],
    https: ['curl https://<host>/<ścieżka>'],
    ftp: ['curl ftp://<login>:<hasło>@<host>/<plik>'],
    ntp: ['w32tm /config /manualpeerlist:<serwer> /syncfromflags:manual /update, potem w32tm /resync'],
    hosts: ['echo <adres> <nazwa> >> C:\\Windows\\System32\\drivers\\etc\\hosts · type C:\\Windows\\System32\\drivers\\etc\\hosts'],
    ipv6: ['netsh interface ipv6 set interface GigabitEthernet0/0 routerdiscovery=enabled'],
    'tcp-send': ['okno komputera → Narzędzia (albo komputer z systemem Pingwinek: nc <host> <port>)'],
    'udp-send': ['okno komputera → Narzędzia (albo komputer z systemem Pingwinek: nc -u <host> <port>)'],
    dot1x: ['okno komputera → Narzędzia → 802.1X (albo komputer z systemem Pingwinek: nmcli)'],
    print: ['okno komputera → Narzędzia → Drukuj'],
    mail: ['okno komputera → Poczta'],
    set: ['nazwę zmienisz w oknie komputera (✎ przy nazwie)'],
  },
  linux: {
    http: ['curl http://<host>/<ścieżka>'],
    https: ['curl https://<host>/<ścieżka>'],
    ftp: ['curl ftp://<login>:<hasło>@<host>/<plik>'],
    ntp: ['sudo ntpdate <serwer>'],
    hosts: ['echo "<adres> <nazwa>" | sudo tee -a /etc/hosts · sudo sed -i \'/<nazwa>/d\' /etc/hosts'],
    ipv6: ['sudo sysctl -w net.ipv6.conf.GigabitEthernet0/0.autoconf=1'],
    'tcp-send': ['head -c 4000 /dev/zero | nc <host> <port>'],
    'udp-send': ['head -c 4000 /dev/zero | nc -u <host> <port>'],
    dot1x: [
      'nmcli connection modify GigabitEthernet0/0 802-1x.eap md5 802-1x.identity <login> 802-1x.password <hasło>, potem nmcli connection up GigabitEthernet0/0',
    ],
    print: ['lp -h <adres drukarki> <plik>'],
    mail: ['okno komputera → Poczta'],
    set: ['sudo hostnamectl set-hostname <nazwa>'],
    service: ['systemctl status · sudo systemctl start | stop <usługa> (apache2, bind9, isc-dhcp-server, vsftpd, postfix, chrony, inetd)'],
    'dns-record': ['echo "www IN A <adres>" | sudo tee -a /etc/bind/db.<domena> · cat /etc/bind/db.<domena>'],
    web: ['echo "<treść>" | sudo tee /var/www/html/<strona> · sudo rm /var/www/html/<strona>'],
    'ftp-file': ['echo "<treść>" | sudo tee /srv/ftp/<plik> · sudo rm /srv/ftp/<plik>'],
    user: ['sudo useradd -m <login>, potem echo "<login>:<hasło>" | sudo chpasswd · sudo userdel <login>'],
    'dhcp-server': ['echo "subnet <sieć> netmask <maska> { range <od> <do>; option routers <brama>; }" | sudo tee -a /etc/dhcp/dhcpd.conf'],
    dns64: ['echo "dns64 64:ff9b::/96 { clients { any; }; };" | sudo tee -a /etc/bind/named.conf.options'],
  },
};

// ---------- pomocnicze ----------

/** pakiet narzędzia wyłączony w projekcie – komunikat; null – można używać */
function packGate(c: OsCtx, os: Os, verb: string, docs: CmdDoc[]): CliResult | null {
  const doc = docs.find((x) => x.verb === verb && x.for.includes(c.d.type));
  if (!doc?.pack) return null;
  const list = (Array.isArray(doc.pack) ? doc.pack : [doc.pack]) as PackId[];
  if (list.some((p) => c.packs[p])) return null;
  const names = list.map((p) => PACKS.find((x) => x.id === p)?.name ?? p).join(' / ');
  return res(os, [e(`${verb} korzysta z pakietu „${names}”, który jest wyłączony w tym projekcie`), tip('pakiety włączysz w menu „Pakiety”')]);
}

const userPass = (s: string): [string, string] => {
  const k = s.indexOf(':');
  return k < 0 ? [s, ''] : [s.slice(0, k), s.slice(k + 1)];
};

/** pliki hosts: nagłówek + wpisy */
export function hostsLines(d: Device, os: Os): string[] {
  const head = os === 'windows' ? '# plik hosts – nazwy przypisane na stałe na tym komputerze' : '# /etc/hosts – nazwy przypisane na stałe na tym komputerze';
  return [head, `${'127.0.0.1'.padEnd(16)}localhost`, ...d.hosts.map((h) => `${h.ip.padEnd(16)}${h.name}`)];
}

/** zapis pliku hosts – wiersze „adres nazwa [nazwa…]”; localhost i komentarze są pomijane */
function writeHosts(c: OsCtx, lines: string[]): CliLine[] {
  const backup = c.d.hosts.slice();
  c.d.hosts = [];
  for (const raw of lines) {
    const t = raw.replace(/#.*/, '').trim().split(/\s+/).filter(Boolean);
    if (!t.length) continue;
    if (!fam(t[0])) {
      c.d.hosts = backup;
      return [e(`wpis „${raw.trim()}” – na początku wiersza musi być adres IP`), tip('postać wpisu: <adres> <nazwa>, np. 192.168.2.80 www.szkola.lab')];
    }
    if (t.length < 2) {
      c.d.hosts = backup;
      return [e(`wpis „${raw.trim()}” – po adresie podaj nazwę`), tip('postać wpisu: <adres> <nazwa>')];
    }
    if (/^127\.|^::1$/.test(t[0]) || t.slice(1).every((n) => n === 'localhost')) continue;
    for (const name of t.slice(1)) {
      const r = c.sim(`hosts add ${name} ${t[0]}`);
      if (r.error) {
        c.d.hosts = backup;
        return simLines(r);
      }
    }
  }
  return [];
}

// ---------- pliki konfiguracyjne (Linux) ----------

interface FileOps {
  read: () => string[];
  /** zapis całego pliku; zwraca błędy i podpowiedzi */
  write?: (lines: string[]) => CliLine[];
  remove?: () => CliLine[];
  /** plik tylko do odczytu – czym go zmienić */
  readonly?: string;
  /** plik-atrapa (linuxfs.ts): jest w drzewie katalogów, ale symulator go nie używa */
  dummy?: boolean;
  /** plik ucznia w katalogu domowym – usuwa go bez sudo */
  own?: boolean;
}

function zoneLines(d: Device, z: string): string[] {
  const rel = (n: string) => (n === z ? '@' : n.endsWith(`.${z}`) ? n.slice(0, -(z.length + 1)) : `${n}.`);
  return [
    `; strefa ${z} – rekordy serwera DNS (w symulatorze: A, AAAA, MX)`,
    `$ORIGIN ${z}.`,
    ...d.records
      .filter((r) => zoneOf(d, r.name) === z)
      .map((r) => `${rel(r.name).padEnd(14)}IN  ${r.type.padEnd(6)}${r.type === 'MX' ? `10 ${r.value}.` : r.value}`),
  ];
}

function writeZone(c: OsCtx, z: string, lines: string[]): CliLine[] {
  const d = c.d;
  const fq = (n: string) => (n === '@' ? z : n.endsWith('.') ? n.slice(0, -1) : `${n}.${z}`).toLowerCase();
  const backup = d.records.slice();
  d.records = d.records.filter((r) => zoneOf(d, r.name) !== z);
  const notes: CliLine[] = [];
  for (const raw of lines) {
    const line = raw.replace(/;.*/, '').trim();
    if (!line || line.startsWith('$')) continue;
    const t = line.split(/\s+/);
    let k = 1;
    if (/^\d+$/.test(t[k] ?? '')) k++;
    if ((t[k] ?? '').toUpperCase() === 'IN') k++;
    const type = (t[k++] ?? '').toUpperCase();
    if (type === 'SOA' || type === 'NS') {
      if (!notes.length) notes.push(tip('rekordy SOA i NS symulator pomija – serwer odpowiada z własnych rekordów A, AAAA i MX'));
      continue;
    }
    if (!['A', 'AAAA', 'MX'].includes(type)) {
      d.records = backup;
      return [
        e(`wiersz „${raw.trim()}” – ${type ? `symulator zna tylko wpisy A, AAAA i MX, a nie „${type}”` : 'brak typu rekordu'}`),
        tip('postać rekordu: <nazwa> IN A|AAAA|MX <wartość>, np. www IN A 192.168.1.10'),
      ];
    }
    if (type === 'MX' && /^\d+$/.test(t[k] ?? '')) k++;
    const value = t[k];
    if (!value) {
      d.records = backup;
      return [e(`wiersz „${raw.trim()}” – brak wartości rekordu`), tip('np. www IN A 192.168.1.10 · @ IN MX 10 mail')];
    }
    const r = c.sim(`dns-record add ${fq(t[0])} ${type} ${type === 'MX' ? fq(value) : value}`);
    if (r.error) {
      d.records = backup;
      return [e(`wiersz „${raw.trim()}”`), ...simLines(r)];
    }
  }
  return notes;
}

function dhcpdLines(d: Device): string[] {
  return [
    '# /etc/dhcp/dhcpd.conf – w symulatorze jedna podsieć w jednym wierszu',
    ...d.pools.map(
      (p) =>
        `subnet ${p.network} netmask ${p.mask} { range ${p.start} ${p.end}; option routers ${p.gateway};${p.dns ? ` option domain-name-servers ${p.dns};` : ''} }`,
    ),
  ];
}

function writeDhcpd(c: OsCtx, lines: string[]): CliLine[] {
  const d = c.d;
  const backup: DhcpPool[] = d.pools.slice();
  const restore = () => (d.pools = backup);
  d.pools = [];
  const SYN = tip(
    'subnet 192.168.1.0 netmask 255.255.255.0 { range 192.168.1.100 192.168.1.150; option routers 192.168.1.1; option domain-name-servers 192.168.1.10; }',
  );
  let n = 0;
  for (const raw of lines) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const m = /^subnet\s+(\S+)\s+netmask\s+(\S+)\s*\{(.*)\}\s*;?$/i.exec(line);
    if (!m) {
      if (/;$/.test(line) && !/^subnet/i.test(line)) continue; // ustawienia globalne (np. authoritative;) – pomijane
      restore();
      return [e(`wiersz „${raw.trim()}” – nieobsługiwana składnia`), tip('w symulatorze cała podsieć w jednym wierszu:'), SYN];
    }
    const prefix = maskToPrefix(m[2]);
    if (!isIp(m[1]) || prefix === null) {
      restore();
      return [e(`wiersz „${raw.trim()}” – podsieć to adres sieci i maska`), SYN];
    }
    const opts: Record<string, string> = {};
    for (const st of m[3]
      .split(';')
      .map((x) => x.trim())
      .filter(Boolean)) {
      const r = /^range\s+(\S+)\s+(\S+)$/i.exec(st);
      const op = /^option\s+(routers|domain-name-servers)\s+([^,\s]+)/i.exec(st);
      if (r) opts.range = `${r[1]}-${r[2]}`;
      else if (op) opts[op[1].toLowerCase()] = op[2];
    }
    if (!opts.range || !opts.routers) {
      restore();
      return [e(`podsieć ${m[1]} – brak ${!opts.range ? 'range <od> <do>' : 'option routers <brama>'}`), SYN];
    }
    const name = backup.find((p) => p.network === m[1] && p.mask === m[2])?.name ?? `pula${++n}`;
    const r = c.sim(
      `dhcp-server add ${name} net ${m[1]}/${prefix} gw ${opts.routers} range ${opts.range}${opts['domain-name-servers'] ? ` dns ${opts['domain-name-servers']}` : ''}`,
    );
    if (r.error) {
      restore();
      return [e(`podsieć ${m[1]}`), ...simLines(r)];
    }
  }
  return [];
}

const webName = (path: string) => (path === '/' ? 'index.html' : path.replace(/^\//, ''));
const webPath = (name: string) => (name === 'index.html' || name === '' ? '/' : `/${name}`);

/** ścieżka → operacje na pliku; null – brak takiego pliku */
function linuxFile(c: OsCtx, path: string): FileOps | CliLine[] {
  const d = c.d;
  const srv = d.type === 'server';
  const needSrv = (what: string): CliLine[] => [e(`${path}: na tym komputerze nie ma ${what} – ten plik jest na serwerze`)];
  const p = resolvePath(cwdOf(d), path);
  if (p === '/etc/hosts') return { read: () => hostsLines(d, 'linux'), write: (l) => writeHosts(c, l) };
  if (p === '/etc/resolv.conf') {
    return {
      read: () => ['# serwer DNS systemu (w symulatorze – jeden)', d.dns ? `nameserver ${d.dns}` : '# (brak wpisu nameserver – system nie zna serwera DNS)'],
      write: (lines) => {
        const ns = lines.map((l) => /^\s*nameserver\s+(\S+)/.exec(l)?.[1]).filter((x): x is string => !!x);
        const bad = lines.find((l) => l.trim() && !/^\s*(#|;|nameserver\s|search\s|domain\s|options\s)/.test(l));
        if (bad)
          return [
            e(`wiersz „${bad.trim()}” – w /etc/resolv.conf serwer DNS zapisuje się jako: nameserver <adres>`),
            tip('echo "nameserver 192.168.1.53" | sudo tee /etc/resolv.conf'),
          ];
        if (!ns.length) {
          d.dns = '';
          return [tip('brak wiersza nameserver – system nie ma serwera DNS')];
        }
        const r = c.sim(`dns set ${ns[0]}`);
        return r.error ? simLines(r) : ns.length > 1 ? [tip(`symulator używa jednego serwera DNS – pierwszego (${ns[0]})`)] : [];
      },
    };
  }
  if (p === '/etc/hostname') {
    return {
      read: () => [d.name.toLowerCase()],
      write: (lines) => {
        const n = lines.map((x) => x.trim()).find(Boolean);
        return n ? simLines(c.sim(`set hostname ${n}`)).filter((l) => l.kind !== 'out') : [e('podaj nazwę komputera')];
      },
    };
  }
  if (p === '/etc/passwd')
    return {
      read: () => [
        'root:x:0:0:root:/root:/bin/bash',
        ...(srv ? d.users : []).map((u, k) => `${u.name}:x:${1001 + k}:${1001 + k}::/home/${u.name}:/bin/bash`),
        ...(srv ? [] : ['uczen:x:1000:1000::/home/uczen:/bin/bash']),
      ],
      readonly: 'konta zakłada sudo useradd -m <login>, usuwa sudo userdel <login>',
    };
  if (p.startsWith(HOME + '/')) {
    const name = p.slice(HOME.length + 1);
    const f = d.downloads.find((x) => x.name === name);
    if (!f) return [e(`w symulatorze nie ma pliku „${path}”`), tip('pliki w katalogu domowym: ls')];
    return {
      read: () => f.body.split('\n'),
      readonly: 'to pobrany plik – w symulatorze tylko do odczytu',
      own: true,
      remove: () => {
        d.downloads = d.downloads.filter((x) => x !== f);
        return [];
      },
    };
  }
  if (p.startsWith('/etc/bind/db.')) {
    if (!srv) return needSrv('serwera DNS (bind9)');
    if (!c.packs.dns) return [e('pakiet DNS jest wyłączony w tym projekcie')];
    const z = p.slice('/etc/bind/db.'.length).toLowerCase();
    if (!z.includes('.'))
      return [
        e(`„${z}” to nie jest nazwa domeny`),
        tip(
          `pliki stref: ${
            zones(d)
              .map((x) => `/etc/bind/db.${x}`)
              .join(', ') || '/etc/bind/db.<domena>'
          }`,
        ),
      ];
    return { read: () => zoneLines(d, z), write: (l) => writeZone(c, z, l) };
  }
  if (p === '/etc/bind/named.conf.options') {
    if (!srv) return needSrv('serwera DNS (bind9)');
    return {
      read: () => [
        'options {',
        '        directory "/var/cache/bind";',
        ...(d.dns64 ? [`        dns64 ${d.dns64.prefix}/${d.dns64.len} { clients { any; }; };`] : []),
        '};',
      ],
      write: (lines) => {
        const m = lines.map((l) => /dns64\s+([0-9a-f:]+\/\d+)/i.exec(l)).find(Boolean);
        if (m) return simLines(c.sim(`dns64 enable prefix ${m[1]}`)).filter((l) => l.kind !== 'out');
        if (d.dns64) return simLines(c.sim('dns64 disable')).filter((l) => l.kind !== 'out');
        return [];
      },
    };
  }
  if (p === '/etc/dhcp/dhcpd.conf') {
    if (!srv) return needSrv('serwera DHCP (isc-dhcp-server)');
    if (!c.packs.dhcp) return [e('pakiet DHCP jest wyłączony w tym projekcie')];
    return { read: () => dhcpdLines(d), write: (l) => writeDhcpd(c, l) };
  }
  if (p === '/var/lib/dhcp/dhcpd.leases') {
    if (!srv) return needSrv('serwera DHCP');
    return {
      read: () =>
        d.leases.length
          ? d.leases.map((l) => `lease ${l.ip} { hardware ethernet ${l.mac.toLowerCase()}; client-hostname "${l.host}"; }`)
          : ['# (brak dzierżaw)'],
      readonly: 'dzierżawy zapisuje serwer DHCP',
    };
  }
  if (p === '/etc/mailname') {
    if (!srv) return needSrv('serwera poczty');
    return {
      read: () => [d.mailDomain],
      write: (lines) => {
        const n = lines.map((x) => x.trim()).find(Boolean);
        return n ? simLines(c.sim(`set mail-domain ${n}`)).filter((l) => l.kind !== 'out') : [e('podaj domenę poczty')];
      },
    };
  }
  if (p.startsWith('/var/mail/')) {
    if (!srv) return needSrv('serwera poczty');
    const u = d.users.find((x) => x.name === p.slice('/var/mail/'.length));
    if (!u) return [e(`nie ma skrzynki „${path}”`), tip('skrzynki: ls /var/mail')];
    return {
      read: () => (u.mail.length ? u.mail.flatMap((m) => [`From: ${m.from}`, `To: ${m.to}`, `Subject: ${m.subject}`, '', m.body, '']) : ['(skrzynka pusta)']),
      readonly: 'wiadomości dostarcza serwer poczty',
    };
  }
  if (p === '/etc/ssl/certs/serwer.crt') {
    if (!srv) return needSrv('serwera WWW');
    return {
      read: () => ['-----BEGIN CERTIFICATE-----', `(certyfikat dla CN=${d.certName || '-'})`, '-----END CERTIFICATE-----'],
      readonly: 'certyfikat wystawia sudo openssl req … -subj "/CN=<nazwa>" …',
    };
  }
  if (p.startsWith('/var/www/html/')) {
    if (!srv) return needSrv('serwera WWW');
    if (!c.packs.web) return [e('pakiet WWW jest wyłączony w tym projekcie')];
    const wp = webPath(p.slice('/var/www/html/'.length));
    return {
      read: () => {
        const w = d.web.find((x) => x.path === wp);
        return w ? w.body.split('\n') : [];
      },
      write: (lines) => {
        d.web = [...d.web.filter((x) => x.path !== wp), { path: wp, body: lines.join('\n') }];
        return [];
      },
      remove: () => {
        if (!d.web.some((x) => x.path === wp)) return [e(`w symulatorze nie ma pliku „${path}”`), tip('strony serwera: ls /var/www/html')];
        d.web = d.web.filter((x) => x.path !== wp);
        return [];
      },
    };
  }
  if (p.startsWith('/srv/ftp/')) {
    if (!srv) return needSrv('serwera FTP');
    if (!c.packs.ftp) return [e('pakiet FTP jest wyłączony w tym projekcie')];
    const name = p.slice('/srv/ftp/'.length);
    if (!name || name.includes('/')) return [e('w symulatorze pliki FTP leżą bezpośrednio w /srv/ftp'), tip('np. /srv/ftp/notatki.txt')];
    return {
      read: () => {
        const f = d.files.find((x) => x.name === name);
        return f ? f.body.split('\n') : [];
      },
      write: (lines) => {
        d.files = [...d.files.filter((x) => x.name !== name), { name, body: lines.join('\n') }];
        return [];
      },
      remove: () => {
        if (!d.files.some((x) => x.name === name)) return [e(`w symulatorze nie ma pliku „${path}”`), tip('pliki FTP: ls /srv/ftp')];
        d.files = d.files.filter((x) => x.name !== name);
        return [];
      },
    };
  }
  if (isDummyFile(p)) return { read: () => [], readonly: 'atrapa – symulator nie używa tego pliku', dummy: true };
  if (isDir(d, p)) return [e(`„${path}” to katalog, a nie plik`), tip(`zawartość: ls ${path}`)];
  const parent = p.slice(0, p.lastIndexOf('/')) || '/';
  if (isDir(d, parent))
    return [e(`w katalogu ${parent} nie ma pliku „${p.slice(parent.length + (parent === '/' ? 0 : 1))}”`), tip(`pliki w katalogu: ls ${parent}`)];
  const known = srv
    ? '/etc/resolv.conf, /etc/hosts, /etc/hostname, /etc/bind/db.<domena>, /etc/bind/named.conf.options, /etc/dhcp/dhcpd.conf, /var/www/html/<strona>, /srv/ftp/<plik>, /etc/mailname, /etc/passwd'
    : '/etc/resolv.conf, /etc/hosts, /etc/hostname oraz pliki w katalogu domowym (ls)';
  return [e(`w symulatorze nie ma pliku „${path}”`), tip(`pliki: ${known}`)];
}

/** czy plik o tej ścieżce już istnieje (dla cat i sed) */
function exists(c: OsCtx, typed: string, f: FileOps): boolean {
  const path = resolvePath(cwdOf(c.d), typed);
  if (path.startsWith('/var/www/html/')) return c.d.web.some((w) => w.path === webPath(path.slice('/var/www/html/'.length)));
  if (path.startsWith('/srv/ftp/')) return c.d.files.some((x) => x.name === path.slice('/srv/ftp/'.length));
  if (path.startsWith('/etc/bind/db.')) return zones(c.d).includes(path.slice('/etc/bind/db.'.length).toLowerCase());
  void f;
  return true;
}

function catCmd(c: OsCtx, args: string[]): CliResult {
  const files = args.filter((a) => !a.startsWith('-'));
  if (!files.length) return res('linux', [e('podaj plik'), tip('cat /etc/resolv.conf')]);
  const out: CliLine[] = [];
  for (const path of files) {
    const f = linuxFile(c, path);
    if (Array.isArray(f)) return res('linux', [...out, ...f]);
    if (!exists(c, path, f)) return res('linux', [...out, e(`w symulatorze nie ma pliku „${path}”`)]);
    if (f.dummy) out.push(tip(`${resolvePath(cwdOf(c.d), path)} – atrapa: plik jest w układzie katalogów, ale symulator go nie używa`));
    out.push(...f.read().map(o));
  }
  return res('linux', out);
}

function lsCmd(c: OsCtx, root: boolean, args: string[], cmdText: string): CliResult {
  const os = 'linux';
  const d = c.d;
  const typed = args.find((a) => !a.startsWith('-'));
  const all = args.some((a) => /^-\w*a/.test(a));
  const path = resolvePath(cwdOf(d), typed ?? '.');
  const info = listDir(d, path);
  if (!info) {
    const f = linuxFile(c, path);
    if (!Array.isArray(f) && exists(c, path, f)) return res(os, [o(typed ?? path)]);
    const parent = path.slice(0, path.lastIndexOf('/')) || '/';
    return res(os, [e(`nie ma katalogu „${typed ?? path}”`), tip(isDir(d, parent) ? `katalogi obok: ls ${parent}` : 'cały układ zaczyna się od: ls /')]);
  }
  if (info.rootOnly && !root) return res(os, [e(`${path} – do tego katalogu zagląda tylko administrator`), tip(`sudo ${cmdText}`)]);
  const names = [...(all ? ['./', '../'] : []), ...info.entries.map((x) => (x.dir ? `${x.name}/` : x.name))];
  const lines: CliLine[] = [o(names.length ? names.join('  ') : '(pusty katalog)')];
  if (info.dummy) lines.push(tip(`atrapa: ${dummyNote(path)} – symulator nic tu nie przechowuje`));
  return res(os, lines);
}

/** nano – otwiera plik w edytorze okna urządzenia; bez sudo pliki systemu tylko do odczytu */
function nanoCmd(c: OsCtx, root: boolean, args: string[], cmdText: string): CliResult {
  const os = 'linux';
  const files = args.filter((a) => !a.startsWith('-'));
  if (!files.length) return res(os, [e('podaj plik do otwarcia'), tip(c.d.type === 'server' ? 'sudo nano /var/www/html/index.html' : 'sudo nano /etc/hosts')]);
  if (files.length > 1) return res(os, [e('edytor w symulatorze otwiera jeden plik naraz'), tip(`nano ${files[0]}`)]);
  const path = resolvePath(cwdOf(c.d), files[0]);
  if (isDir(c.d, path)) return res(os, [e(`„${files[0]}” to katalog, a nie plik`), tip(`zawartość: ls ${files[0]}`)]);
  const f = linuxFile(c, path);
  if (Array.isArray(f)) return res(os, f);
  const isNew = !exists(c, path, f);
  if (isNew && !f.write) return res(os, [e(`w symulatorze nie ma pliku „${path}”`)]);
  const writable = !!f.write && root;
  const note = f.dummy
    ? 'atrapa – symulator nie używa tego pliku, więc zmian nie da się zapisać'
    : !f.write
      ? `tylko do odczytu: ${f.readonly ?? 'plik systemowy'}`
      : !root
        ? `tylko do odczytu – plik należy do administratora; zapis: sudo ${cmdText}`
        : isNew
          ? 'nowy plik – powstanie po zapisie'
          : undefined;
  const edit: EditFile = { path, text: isNew ? '' : f.read().join('\n'), writable, root, note };
  return { ...res(os, [o(`edytor: ${path}${writable ? '' : ' (tylko do odczytu)'}`)]), edit };
}

/** Zapis z edytora: tekst przechodzi przez tę samą funkcję zapisu co echo … | sudo tee <plik>. */
export function saveEdited(c: OsCtx, path: string, text: string, root: boolean): CliResult {
  const os = 'linux';
  if (!root) return res(os, NEED_ROOT(`nano ${path}`));
  const lines = text.replace(/\r/g, '').split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  const r = writeTo(c, path, lines, false);
  if (r.some((l) => l.kind === 'err')) return res(os, r);
  return res(os, [o(`zapisano: ${path} (${lines.length} ${plural(lines.length, 'wiersz', 'wiersze', 'wierszy')})`), ...r]);
}

/** cd – zmiana bieżącego katalogu (widać go w znaku zachęty) */
function cdCmd(c: OsCtx, root: boolean, args: string[]): CliResult {
  const os = 'linux';
  const d = c.d;
  if (root) return res(os, [e('cd zmienia katalog samej powłoki – sudo go nie obejmuje'), tip(`zawartość katalogu: sudo ls ${args[0] ?? '/root'}`)]);
  if (args.length > 1) return res(os, [e('cd przyjmuje jeden katalog'), tip('cd <katalog>')]);
  const typed = args[0] ?? '~';
  if (typed === '-') return res(os, [e('powrót do poprzedniego katalogu (cd -) nie jest obsługiwany'), tip('cd ~')]);
  const path = resolvePath(cwdOf(d), typed);
  const info = listDir(d, path);
  if (!info) {
    const f = linuxFile(c, path);
    if (!Array.isArray(f) && exists(c, path, f)) return res(os, [e(`„${typed}” to plik, a nie katalog`), tip(`treść pliku: cat ${typed}`)]);
    return res(os, [e(`nie ma katalogu „${typed}”`), tip('katalogi: ls')]);
  }
  if (info.rootOnly) return res(os, [e(`${path} – do tego katalogu wchodzi tylko administrator`), tip(`zawartość: sudo ls ${path}`)]);
  d.cwd = path === HOME ? undefined : path;
  return res(os, info.dummy ? [tip(`atrapa: ${dummyNote(path)} – symulator nic tu nie przechowuje`)] : []);
}

function writeTo(c: OsCtx, path: string, text: string[], append: boolean): CliLine[] {
  const f = linuxFile(c, path);
  if (Array.isArray(f)) return f;
  if (!f.write) return [e(`${path} – tego pliku nie zmienia się ręcznie: ${f.readonly ?? 'plik systemowy'}`)];
  const before = exists(c, path, f) ? f.read() : [];
  return f.write(append ? [...before, ...text] : text);
}

/** echo … | sudo tee [-a] plik · echo … > plik · echo … | sudo chpasswd · echo/head … | nc */
function linuxPipe(c: OsCtx, raw: string): CliResult {
  const os = 'linux';
  const parts = splitPipe(raw);
  const src = parts[0].trim();
  const sink = parts[1]?.trim();
  if (parts.length > 2) return res(os, [e('symulator obsługuje jeden potok: polecenie | polecenie')]);
  // źródło danych
  let text: string[] | null = null;
  let size: number | null = null;
  let redirect: { op: string; file: string } | null = null;
  let sudoEcho = false;
  const hm = /^head\s+-c\s+(\d+)\s+\/dev\/(?:zero|urandom)$/.exec(src);
  if (hm) size = Number(hm[1]);
  else {
    const m = /^(sudo\s+)?echo(?:\s+(-[ne]+))?(?:\s+(.*?))?\s*(?:(>>?)\s*(\S+))?$/.exec(src);
    if (!m)
      return res(os, [e('nieobsługiwane polecenie przed „|”'), tip('echo "<tekst>" | sudo tee <plik>'), tip('head -c <bajty> /dev/zero | nc <host> <port>')]);
    sudoEcho = !!m[1];
    let body = (m[3] ?? '').trim();
    if (/^".*"$|^'.*'$/.test(body)) body = body.slice(1, -1);
    if (m[2]?.includes('e')) body = body.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
    text = m[2]?.includes('n') && !body ? [] : body.split('\n');
    if (m[4]) redirect = { op: m[4], file: m[5] };
  }
  if (redirect) {
    if (sink) return res(os, [e('przekierowanie > i potok | naraz – symulator tego nie obsługuje')]);
    const fix = `echo "${(text ?? []).join('\\n')}" | sudo tee${redirect.op === '>>' ? ' -a' : ''} ${redirect.file}`;
    const f = linuxFile(c, redirect.file);
    if (Array.isArray(f)) return res(os, f);
    return res(
      os,
      sudoEcho
        ? [
            e(
              `${redirect.file} może zmienić tylko administrator – sudo obejmuje tu samo echo, a przekierowanie „${redirect.op}” działa już z prawami zwykłego użytkownika`,
            ),
            tip(fix),
          ]
        : [e(`${redirect.file} może zmienić tylko administrator – przekierowanie > działa z prawami zwykłego użytkownika`), tip(fix)],
    );
  }
  if (!sink) return res(os, (text ?? []).map(o));
  const st = tokens(sink);
  let root = false;
  if (st[0] === 'sudo') {
    root = true;
    st.shift();
  }
  if (st[0] === 'nc' || st[0] === 'netcat') {
    const gate = packGate(c, os, 'nc', LINUX_TOOL_DOCS);
    if (gate) return gate;
    const n = size ?? new TextEncoder().encode((text ?? []).join('\n') + '\n').length;
    return ncCmd(c, st.slice(1), n, true);
  }
  if (text === null) return res(os, [e('dane z /dev/zero przyjmuje w symulatorze tylko nc'), tip('head -c 4000 /dev/zero | nc <host> <port>')]);
  if (st[0] === 'tee') {
    const append = st.includes('-a') || st.includes('--append');
    const file = st.slice(1).find((x) => !x.startsWith('-'));
    if (!file) return res(os, [e('podaj plik po tee'), tip('echo "<tekst>" | sudo tee <plik>')]);
    const f = linuxFile(c, file);
    if (Array.isArray(f)) return res(os, f);
    if (!root)
      return res(os, [
        e(`${file} może zmienić tylko administrator – sudo musi stać przed tee, bo to tee zapisuje plik`),
        tip(`… | sudo tee${append ? ' -a' : ''} ${file}`),
      ]);
    const r = writeTo(c, file, text, append);
    if (r.some((l) => l.kind === 'err')) return res(os, r);
    const notes = [...r];
    if (!append && file === '/etc/hosts') notes.push(tip('bez -a tee zastępuje cały plik – poprzednie wpisy zostały usunięte'));
    return res(os, [...text.map(o), ...notes]);
  }
  if (st[0] === 'chpasswd') {
    if (!root) return res(os, NEED_ROOT('chpasswd'));
    return chpasswd(c, text);
  }
  return res(os, [e(`symulator obsługuje po „|” tylko: sudo tee, sudo chpasswd, nc (nie „${st[0] ?? ''}”)`)]);
}

/** podział wiersza na części potoku (poza cudzysłowami) */
function splitPipe(raw: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = '';
  for (const ch of raw) {
    if (q) {
      if (ch === q) q = '';
      cur += ch;
    } else if (ch === '"' || ch === "'") {
      q = ch;
      cur += ch;
    } else if (ch === '|') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** sed -i '/wzorzec/d' plik · sed -i 's/stary/nowy/[g]' plik */
function sedCmd(c: OsCtx, root: boolean, args: string[], cmdText: string): CliResult {
  const os = 'linux';
  const inPlace = args.some((a) => a === '-i' || a.startsWith('-i'));
  const rest = args.filter((a) => !a.startsWith('-'));
  const [expr, file] = rest;
  const SYN = [tip("sudo sed -i '/<tekst>/d' <plik> – usuwa wiersze z tekstem"), tip("sudo sed -i 's/<stary>/<nowy>/' <plik> – zmienia tekst")];
  if (!expr || !file) return res(os, [e('podaj wyrażenie i plik'), ...SYN]);
  let apply: (lines: string[]) => string[];
  const del = /^\/(.+)\/d$/.exec(expr);
  const sub = /^s(.)(.*?)\1(.*?)\1(g?)$/.exec(expr);
  const re = (src: string, flags = '') => {
    try {
      return new RegExp(src, flags);
    } catch {
      return null;
    }
  };
  if (del) {
    const r = re(del[1]);
    if (!r) return res(os, [e(`niepoprawny wzorzec „${del[1]}”`)]);
    apply = (lines) => lines.filter((l) => !r.test(l));
  } else if (sub) {
    const r = re(sub[2], sub[4]);
    if (!r) return res(os, [e(`niepoprawny wzorzec „${sub[2]}”`)]);
    apply = (lines) => lines.map((l) => l.replace(r, sub[3]));
  } else return res(os, [e(`nieobsługiwane wyrażenie sed „${expr}”`), ...SYN]);
  const f = linuxFile(c, file);
  if (Array.isArray(f)) return res(os, f);
  if (!exists(c, file, f)) return res(os, [e(`w symulatorze nie ma pliku „${file}”`)]);
  const before = f.read();
  const after = apply(before);
  if (!inPlace) return res(os, [...after.map(o), tip('bez -i sed tylko wyświetla wynik – plik się nie zmienia')]);
  if (!f.write) return res(os, [e(`${file} – tego pliku nie zmienia się ręcznie: ${f.readonly ?? 'plik systemowy'}`)]);
  if (!root) return res(os, NEED_ROOT(cmdText));
  const changed = before.filter((l, k) => after[k] !== l).length + Math.abs(before.length - after.length);
  if (!changed) return res(os, [tip('żaden wiersz nie pasuje do wzorca – plik bez zmian'), tip(`zawartość: cat ${file}`)]);
  const r = f.write(after);
  if (r.some((l) => l.kind === 'err')) return res(os, r);
  const n = del ? before.length - after.length : changed;
  return res(os, [o(`${file}: ${del ? 'usunięto' : 'zmieniono'} ${n} ${plural(n, 'wiersz', 'wiersze', 'wierszy')}`), ...r, tip(`sprawdź: cat ${file}`)]);
}

function rmCmd(c: OsCtx, root: boolean, args: string[], cmdText: string): CliResult {
  const os = 'linux';
  const files = args.filter((a) => !a.startsWith('-'));
  if (!files.length) return res(os, [e('podaj plik do usunięcia'), tip(c.d.type === 'server' ? 'sudo rm /var/www/html/<strona>' : 'rm <plik>')]);
  const out: CliLine[] = [];
  for (const file of files) {
    const f = linuxFile(c, file);
    if (Array.isArray(f)) return res(os, f);
    if (!f.remove)
      return res(os, [e(`${file} – w symulatorze nie usuwa się tego pliku`), ...(f.write ? [tip(`wpisy usuniesz: sudo sed -i '/<tekst>/d' ${file}`)] : [])]);
    if (!root && !f.own) return res(os, NEED_ROOT(cmdText));
    const r = f.remove();
    if (r.length) return res(os, [...out, ...r]);
    out.push(o(`usunięto: ${file}`));
  }
  return res(os, out);
}

// ---------- konta (serwer) ----------

function chpasswd(c: OsCtx, lines: string[]): CliResult {
  const os = 'linux';
  if (c.d.type !== 'server') return res(os, [e('w symulatorze konta (FTP, poczta) zakłada się na serwerze')]);
  const done: CliLine[] = [];
  for (const l of lines.map((x) => x.trim()).filter(Boolean)) {
    const [name, pass] = userPass(l);
    if (!pass) return res(os, [e(`wiersz „${l}” – postać: <login>:<hasło>`), tip('echo "nauczyciel:tajne1" | sudo chpasswd')]);
    if (!c.d.users.some((u) => u.name === name)) return res(os, [e(`na serwerze nie ma konta „${name}”`), tip(`najpierw: sudo useradd -m ${name}`)]);
    const r = c.sim(`user add ${name} ${pass}`);
    if (r.error) return res(os, simLines(r));
    done.push(o(`${name}: hasło zmienione`));
  }
  return res(os, done);
}

function accountCmd(c: OsCtx, verb: string, root: boolean, args: string[], cmdText: string): CliResult {
  const os = 'linux';
  const d = c.d;
  if (d.type !== 'server') return res(os, [e('w symulatorze konta (FTP, poczta) zakłada się na serwerze')]);
  if (!c.packs.ftp && !c.packs.mail) return res(os, [e('konta służą do FTP i poczty – oba pakiety są wyłączone w tym projekcie')]);
  if (verb === 'passwd')
    return res(os, [
      e('passwd pyta o hasło interaktywnie – w symulatorze hasło ustawia chpasswd'),
      tip(`echo "${args[0] ?? '<login>'}:<hasło>" | sudo chpasswd`),
    ]);
  if (verb === 'getent') {
    if (args[0] !== 'passwd') return res(os, [e('symulator obsługuje: getent passwd')]);
    return catCmd(c, ['/etc/passwd']);
  }
  const name = args.filter((a) => !a.startsWith('-')).pop();
  if (!name) return res(os, [e('podaj login'), tip(`sudo ${verb} ${verb === 'useradd' ? '-m ' : ''}<login>`)]);
  if (!root) return res(os, NEED_ROOT(cmdText));
  if (verb === 'useradd' || verb === 'adduser') {
    if (!/^[a-z_][a-z0-9_-]*$/.test(name)) return res(os, [e(`„${name}” – login z małych liter, cyfr, _ i -`)]);
    if (d.users.some((u) => u.name === name))
      return res(os, [e(`konto „${name}” jest już założone`), tip(`nowe hasło: echo "${name}:<hasło>" | sudo chpasswd`)]);
    d.users.push({ name, pass: '', mail: [] });
    return res(os, [
      o(`konto ${name} założone (katalog /home/${name})`),
      tip(`konto bez hasła – nie zaloguje się, dopóki nie ustawisz: echo "${name}:<hasło>" | sudo chpasswd`),
    ]);
  }
  // userdel
  if (!d.users.some((u) => u.name === name)) return res(os, [e(`na serwerze nie ma konta „${name}”`), tip('konta: cat /etc/passwd')]);
  const r = c.sim(`user del ${name}`);
  if (d.cwd?.startsWith(`/home/${name}`)) d.cwd = undefined;
  return res(os, r.error ? simLines(r) : [o(`konto ${name} usunięte${args.includes('-r') ? ` razem z katalogiem /home/${name}` : ''}`)]);
}

// ---------- usługi (serwer) ----------

const UNITS: Record<string, ServiceName[]> = {
  apache2: ['http', 'https'],
  bind9: ['dns'],
  named: ['dns'],
  'isc-dhcp-server': ['dhcp'],
  vsftpd: ['ftp'],
  postfix: ['mail'],
  dovecot: ['mail'],
  chrony: ['ntp'],
  chronyd: ['ntp'],
  ntpsec: ['ntp'],
  inetd: ['discard'],
  'openbsd-inetd': ['discard'],
};
const UNIT_OF: Record<ServiceName, string> = {
  http: 'apache2',
  https: 'apache2',
  dns: 'bind9',
  dhcp: 'isc-dhcp-server',
  ftp: 'vsftpd',
  mail: 'postfix',
  ntp: 'chrony',
  discard: 'inetd',
};
const UNIT_TEXT: Record<string, string> = {
  apache2: 'serwer WWW (HTTP 80, HTTPS 443)',
  bind9: 'serwer DNS (53)',
  'isc-dhcp-server': 'serwer DHCP (UDP 67)',
  vsftpd: 'serwer FTP (TCP 21)',
  postfix: 'serwer poczty (SMTP 25, POP3 110)',
  chrony: 'serwer czasu NTP (UDP 123)',
  inetd: 'usługa discard (port 9) – odbiera dane testowe',
};
/** moduł ssl apache2 wyłączony (a2dismod ssl) – start apache2 nie włącza wtedy HTTPS */
const sslOff = new Set<string>();

function unitsOn(c: OsCtx): string[] {
  const seen = new Set<string>();
  for (const s of Object.keys(UNIT_OF) as ServiceName[]) if (serviceEnabled(c.packs, s)) seen.add(UNIT_OF[s]);
  return [...seen];
}

function unitState(c: OsCtx, unit: string): string {
  const svcs = (UNITS[unit] ?? []).filter((s) => serviceEnabled(c.packs, s));
  const on = svcs.filter((s) => c.d.services[s]);
  if (!on.length) return 'zatrzymana';
  if (unit === 'apache2' && on.length < svcs.length)
    return on.includes('http') ? 'uruchomiona (tylko HTTP – moduł ssl wyłączony)' : 'uruchomiona (tylko HTTPS)';
  return 'uruchomiona';
}

function systemctl(c: OsCtx, root: boolean, args: string[], cmdText: string, sysv = false): CliResult {
  const os = 'linux';
  if (c.d.type !== 'server') return res(os, [e('na komputerze w symulatorze nie działają usługi sieciowe – są na serwerze')]);
  const avail = unitsOn(c);
  const listAll = () =>
    res(
      os,
      cols(
        ['USŁUGA', 'STAN', 'OPIS'],
        avail.map((u) => [`${u}.service`, unitState(c, u), UNIT_TEXT[u] ?? '']),
      ).map(o),
    );
  const flags = args.filter((a) => a.startsWith('-'));
  const pos = args.filter((a) => !a.startsWith('-'));
  let action: string | undefined;
  let unitArg: string | undefined;
  if (sysv) {
    if (flags.includes('--status-all')) return listAll();
    [unitArg, action] = pos;
  } else {
    [action, unitArg] = pos;
    if (!action || action === 'list-units' || action === 'list-unit-files') return listAll();
  }
  const ACTIONS = ['start', 'stop', 'restart', 'reload', 'status', 'enable', 'disable', 'is-active'];
  const simSvc = (sysv ? unitArg : action) as ServiceName | undefined;
  const simAct = sysv ? action : unitArg;
  if ((simAct === 'on' || simAct === 'off') && simSvc && UNIT_OF[simSvc]) {
    return res(os, [e('„on/off” to składnia symulatora'), tip(`w Pingwinku: sudo systemctl ${simAct === 'on' ? 'start' : 'stop'} ${UNIT_OF[simSvc]}`)]);
  }
  const syn = sysv ? 'service <usługa> start | stop | restart | status' : 'systemctl start | stop | restart | status <usługa>';
  if (!action || !ACTIONS.includes(action))
    return res(os, [e(action ? `nieznana akcja „${action}”` : 'podaj akcję'), ...suggest(action ?? '', ACTIONS, [tip(syn)])]);
  if (!unitArg) {
    if (action === 'status') return listAll();
    return res(os, [e('podaj usługę'), tip(`usługi: ${avail.join(', ')}`)]);
  }
  const unit = unitArg.replace(/\.service$/, '').toLowerCase();
  const svcs = (UNITS[unit] ?? []).filter((s) => serviceEnabled(c.packs, s));
  if (!svcs.length) {
    const simName = (Object.keys(UNIT_OF) as ServiceName[]).find((s) => s === unit);
    return res(os, [
      e(`ten serwer nie ma usługi „${unitArg}”`),
      ...(simName ? [tip(`usługa ${simName.toUpperCase()} to w Pingwinku: ${UNIT_OF[simName]}`)] : []),
      tip(`usługi: ${avail.join(', ')}`),
    ]);
  }
  const canon = UNIT_OF[svcs[0]];
  if (action === 'status' || action === 'is-active') {
    const st = unitState(c, canon);
    return res(os, [o(`● ${canon}.service – ${UNIT_TEXT[canon] ?? ''}`), o(`   Stan: ${st}`)]);
  }
  if (!root) return res(os, NEED_ROOT(cmdText));
  const on = action === 'start' || action === 'restart' || action === 'reload' || (action === 'enable' && flags.includes('--now'));
  const off = action === 'stop' || (action === 'disable' && flags.includes('--now'));
  if (!on && !off)
    return res(os, [
      o(`${canon}: ${action === 'enable' ? 'uruchamiana przy starcie systemu' : 'nie uruchomi się przy starcie systemu'}`),
      tip(`teraz: sudo systemctl ${action === 'enable' ? 'start' : 'stop'} ${canon} (albo ${action} --now)`),
    ]);
  for (const s of svcs) {
    const want = on && !(s === 'https' && sslOff.has(c.d.id));
    const r = c.sim(`service ${s} ${want ? 'on' : 'off'}`);
    if (r.error) return res(os, simLines(r));
  }
  const extra = canon === 'apache2' && on && sslOff.has(c.d.id) ? [tip('moduł ssl jest wyłączony – HTTPS nie działa (włączysz: sudo a2enmod ssl)')] : [];
  return res(os, [o(`${canon}: ${unitState(c, canon)}`), ...extra]);
}

function a2mod(c: OsCtx, verb: string, root: boolean, args: string[], cmdText: string): CliResult {
  const os = 'linux';
  if (c.d.type !== 'server') return res(os, [e('serwer WWW (apache2) działa na serwerze')]);
  if (args[0] !== 'ssl')
    return res(os, [e(args[0] ? `moduł „${args[0]}” – symulator obsługuje tylko moduł ssl (HTTPS)` : 'podaj moduł'), tip(`sudo ${verb} ssl`)]);
  if (!root) return res(os, NEED_ROOT(cmdText));
  if (!serviceEnabled(c.packs, 'https')) return res(os, [e('HTTPS jest wyłączony w pakietach tego projektu')]);
  const enable = verb === 'a2enmod';
  if (enable) sslOff.delete(c.d.id);
  else sslOff.add(c.d.id);
  if (!enable) c.sim('service https off');
  else if (c.d.services.http) c.sim('service https on');
  return res(os, [
    o(`moduł ssl ${enable ? 'włączony' : 'wyłączony'} – HTTPS ${enable ? (c.d.services.http ? 'działa' : 'ruszy po uruchomieniu apache2') : 'nie działa'}`),
    enable && !c.d.services.http
      ? tip('sudo systemctl start apache2')
      : tip('w prawdziwym systemie potem: sudo systemctl restart apache2 (w symulatorze zmiana działa od razu)'),
  ]);
}

function opensslCmd(c: OsCtx, root: boolean, args: string[], cmdText: string): CliResult {
  const os = 'linux';
  if (c.d.type !== 'server') return res(os, [e('certyfikat TLS wystawia się w symulatorze na serwerze WWW')]);
  if (args[0] === 'x509') return res(os, [o(`subject=CN = ${c.d.certName || '-'}`)]);
  if (args[0] !== 'req')
    return res(os, [
      e(args[0] ? `openssl ${args[0]} – symulator obsługuje: openssl req, openssl x509` : 'podaj polecenie openssl'),
      tip('sudo openssl req -x509 -newkey rsa:2048 -nodes -subj "/CN=www.szkola.lab" -keyout /etc/ssl/private/serwer.key -out /etc/ssl/certs/serwer.crt'),
    ]);
  const k = args.indexOf('-subj');
  const cn = k >= 0 ? /CN=([^/\s]+)/.exec(args[k + 1] ?? '')?.[1] : undefined;
  if (!cn)
    return res(os, [
      e('podaj nazwę serwera w certyfikacie: -subj "/CN=<nazwa>"'),
      tip('nazwa musi być tą, którą wpisuje się w przeglądarce, np. www.szkola.lab'),
    ]);
  if (!root) return res(os, NEED_ROOT(cmdText));
  const r = c.sim(`set certificate ${cn}`);
  return res(os, r.error ? simLines(r) : [o(`certyfikat wystawiony dla CN=${cn.toLowerCase()} (/etc/ssl/certs/serwer.crt)`)]);
}

// ---------- pobieranie: curl, wget ----------

function fetchUrl(c: OsCtx, os: Os, verb: string, args: string[]): CliResult {
  if (c.d.type !== 'pc') return res(os, [e(`${verb} uruchom na komputerze – serwer w symulatorze udostępnia strony i pliki, ale ich nie pobiera`)]);
  let user = '';
  let pass = '';
  let v = '';
  let url = '';
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a === '-u' || a === '--user') [user, pass] = userPass(args[++k] ?? '');
    else if (a.startsWith('--user=')) user = a.slice(7);
    else if (a.startsWith('--password=')) pass = a.slice(11);
    else if (a === '-4' || a === '-6') v = ` ${a}`;
    else if (/^-(s|i|v|L|k|O|q|-silent|-include)$/.test(a)) continue;
    else if (a.startsWith('-')) return res(os, [e(`symulator nie zna opcji „${a}”`), tip('obsługiwane: -u <login>:<hasło>, -4, -6')]);
    else if (!url) url = a;
    else return res(os, [e(`nadmiarowy argument „${a}”`)]);
  }
  if (!url) return res(os, [e('podaj adres URL'), tip(`${verb} http://www.szkola.lab/`)]);
  const m = /^(?:([a-z]+):\/\/)?(?:([^:@/\s]+)(?::([^@/\s]*))?@)?([^/:\s]+)(?::\d+)?(\/\S*)?$/i.exec(url);
  if (!m) return res(os, [e(`niepoprawny adres „${url}”`), tip(`${verb} http://<host>/<ścieżka>`)]);
  const scheme = (m[1] ?? 'http').toLowerCase();
  const host = m[4];
  const path = m[5] ?? '/';
  if (scheme === 'ftp') {
    if (!c.packs.ftp) return res(os, [e('pakiet FTP jest wyłączony w tym projekcie')]);
    user = m[2] ?? user;
    pass = m[3] ?? pass;
    if (!user || !pass)
      return res(os, [
        e('serwer FTP wymaga zalogowania – podaj login i hasło'),
        tip(`${verb} ftp://<login>:<hasło>@${host}${path}`),
        ...(verb === 'curl' ? [tip(`curl -u <login>:<hasło> ftp://${host}${path}`)] : []),
      ]);
    if (path.endsWith('/')) return res(os, simLines(c.sim(`ftp ${host} list user ${user} pass ${pass}${v}`)));
    const file = path.replace(/^\/+/, '');
    if (file.includes('/')) return res(os, [e('na serwerze FTP w symulatorze pliki leżą w jednym katalogu'), tip(`${verb} ftp://…@${host}/<plik>`)]);
    return res(os, simLines(c.sim(`ftp ${host} get ${file} user ${user} pass ${pass}${v}`)));
  }
  if (scheme !== 'http' && scheme !== 'https')
    return res(os, [
      e(`symulator pobiera tylko strony WWW i pliki FTP – „${scheme}” to inny sposób przesyłania`),
      tip('obsługiwane: http://, https://, ftp://'),
    ]);
  if (!c.packs.web) return res(os, [e('pakiet WWW jest wyłączony w tym projekcie')]);
  return res(os, simLines(c.sim(`${scheme} ${host}${path !== '/' ? ` ${path}` : ''}${v}`)));
}

// ---------- transport: nc ----------

function ncCmd(c: OsCtx, args: string[], size: number | null, piped = false): CliResult {
  const os = 'linux';
  let udp = false;
  let v = '';
  const pos: string[] = [];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a === '-u') udp = true;
    else if (a === '-4' || a === '-6') v = ` ${a}`;
    else if (a === '-q' || a === '-w') k++;
    else if (a === '-v' || a === '-n' || a === '-N') continue;
    else if (a === '-l')
      return res(os, [e('nasłuchiwanie (-l) nie jest obsługiwane – odbiorcą danych testowych jest usługa discard serwera (port 9)'), tip('nc <serwer> 9')]);
    else if (a === '-z') return res(os, [e('skanowanie portów (-z) nie jest obsługiwane'), tip('wysłanie danych: nc <host> <port>')]);
    else if (a.startsWith('-')) return res(os, [e(`symulator nie zna opcji „${a}”`), tip('obsługiwane: -u, -4, -6')]);
    else pos.push(a);
  }
  const [host, port] = pos;
  if (!host || !port) return res(os, [e('podaj odbiorcę i port'), tip('head -c 4000 /dev/zero | nc <host> <port>')]);
  if (!/^\d+$/.test(port)) return res(os, [e(`port to liczba od 1 do 65535 – „${port}” się nie nadaje`)]);
  const n = size ?? 4000;
  const r = c.sim(`${udp ? 'udp-send' : 'tcp-send'} ${host} port ${port} size ${n}${v}`);
  const extra = !piped
    ? [tip(`symulator wysyła ${n} B danych testowych; ilość ustalisz: head -c <bajty> /dev/zero | nc ${udp ? '-u ' : ''}${host} ${port}`)]
    : [];
  return res(os, [...extra, ...simLines(r)]);
}

// ---------- 802.1X: nmcli ----------

const eapCfg = new Map<string, { eap: string; user: string; pass: string }>();

function nmcli(c: OsCtx, args: string[]): CliResult {
  const os = 'linux';
  const obj = args[0] ?? '';
  const sub = args[1] ?? '';
  const isObj = (w: string, full: string) => w.length > 0 && full.startsWith(w);
  if (!obj || isObj(obj, 'device')) {
    const rows = c.d.ifaces.filter((i) => !i.tunnel).map((i) => [i.name, 'ethernet', i.up ? 'połączono' : 'rozłączono', i.name]);
    return res(os, cols(['URZĄDZENIE', 'TYP', 'STAN', 'POŁĄCZENIE'], rows).map(o));
  }
  if (!isObj(obj, 'connection'))
    return res(os, [
      e(`„${obj}” – symulator obsługuje w nmcli połączenia (connection) i podgląd kart (device)`),
      tip('nmcli device status · nmcli connection modify | up | down <if>'),
    ]);
  const name = args[2];
  if (!sub || isObj(sub, 'show')) {
    if (!name)
      return res(
        os,
        cols(
          ['NAZWA', 'TYP', 'URZĄDZENIE'],
          c.d.ifaces.filter((i) => !i.tunnel).map((i) => [i.name, 'ethernet', i.name]),
        ).map(o),
      );
    const cfg = eapCfg.get(`${c.d.id}/${name}`);
    return res(os, [
      o(`connection.id:          ${name}`),
      o(`802-1x.eap:             ${cfg?.eap ?? '--'}`),
      o(`802-1x.identity:        ${cfg?.user ?? '--'}`),
      o(`802-1x.password:        ${cfg ? '<ukryte>' : '--'}`),
    ]);
  }
  const i = ifaceArg(c.d, name, os);
  if (Array.isArray(i)) return res(os, i);
  const key = `${c.d.id}/${i.name}`;
  if (isObj(sub, 'modify')) {
    const kv = args.slice(3);
    if (kv.length % 2) return res(os, [e('ustawienia podaje się parami: <klucz> <wartość>')]);
    const cfg = { ...(eapCfg.get(key) ?? { eap: '', user: '', pass: '' }) };
    for (let k = 0; k < kv.length; k += 2) {
      const [kk, vv] = [kv[k].toLowerCase(), kv[k + 1]];
      if (kk === '802-1x.eap') {
        if (vv.toLowerCase() !== 'md5') return res(os, [e(`metoda EAP „${vv}” – symulator obsługuje EAP-MD5`), tip('802-1x.eap md5')]);
        cfg.eap = 'md5';
      } else if (kk === '802-1x.identity') cfg.user = vv;
      else if (kk === '802-1x.password') cfg.pass = vv;
      else
        return res(os, [
          e(`ustawienie „${kv[k]}” – symulator obsługuje w nmcli tylko 802-1x.eap, 802-1x.identity, 802-1x.password`),
          tip('adres karty: sudo ip addr add <adres>/<prefiks> dev GigabitEthernet0/0'),
        ]);
    }
    eapCfg.set(key, cfg);
    return res(os, [o(`${i.name}: login i hasło 802.1X zapisane`), tip(`zaczną działać po: nmcli connection up ${i.name}`)]);
  }
  if (isObj(sub, 'up')) {
    const cfg = eapCfg.get(key);
    if (!cfg)
      return res(os, [
        o(`połączenie ${i.name} aktywne (bez 802.1X)`),
        tip(`logowanie 802.1X: nmcli connection modify ${i.name} 802-1x.eap md5 802-1x.identity <login> 802-1x.password <hasło>`),
      ]);
    if (!cfg.eap || !cfg.user || !cfg.pass)
      return res(os, [e(`brak ${!cfg.eap ? '802-1x.eap md5' : !cfg.user ? '802-1x.identity <login>' : '802-1x.password <hasło>'}`)]);
    return res(os, simLines(c.sim(`dot1x login user ${cfg.user} pass ${cfg.pass}`)));
  }
  if (isObj(sub, 'down')) {
    if (!eapCfg.has(key)) return res(os, [o(`połączenie ${i.name} zakończone`)]);
    return res(os, simLines(c.sim('dot1x logoff')));
  }
  return res(os, [
    e(`po „nmcli connection” symulator nie rozumie słowa „${sub}”`),
    ...suggest(sub, ['show', 'modify', 'up', 'down'], [tip('nmcli connection show | modify | up | down <if>')]),
  ]);
}

// ---------- SLAAC: sysctl ----------

function sysctl(c: OsCtx, root: boolean, args: string[], cmdText: string): CliResult {
  const os = 'linux';
  const write = args.includes('-w');
  const kv = args.find((a) => !a.startsWith('-'));
  if (!kv) return res(os, [e('podaj parametr'), tip('sysctl net.ipv6.conf.GigabitEthernet0/0.autoconf')]);
  const [key, val] = kv.split('=');
  const m = /^net\.ipv6\.conf\.([^.]+)\.(autoconf|accept_ra)$/.exec(key);
  if (key === 'net.ipv4.ip_forward' || /^net\.ipv6\.conf\.[^.]+\.forwarding$/.test(key)) {
    return res(os, val === undefined ? [o(`${key} = 0`)] : [e('komputer i serwer w symulatorze nie przekazują pakietów – do tego służy router')]);
  }
  if (!m) return res(os, [e(`parametr „${key}” nie jest obsługiwany`), tip('net.ipv6.conf.<if>.autoconf')]);
  if (!c.packs.ipv6) return res(os, [e('pakiet IPv6 jest wyłączony w tym projekcie')]);
  if (m[1] !== 'all' && m[1] !== 'default') {
    const i = ifaceArg(c.d, m[1], os);
    if (Array.isArray(i)) return res(os, i);
  }
  if (val === undefined) return res(os, [o(`${key} = ${c.d.slaac ? 1 : 0}`)]);
  if (!write) return res(os, [e('zmiana parametru wymaga -w'), tip(`sudo sysctl -w ${key}=${val}`)]);
  if (val !== '0' && val !== '1') return res(os, [e('wartość: 1 (włączona) albo 0 (wyłączona)')]);
  if (!root) return res(os, NEED_ROOT(cmdText));
  const r = c.sim(val === '1' ? 'ipv6 autoconf' : 'ipv6 autoconf off');
  return res(os, [o(`${key} = ${val}`), ...simLines(r).filter((l) => l.kind !== 'out')]);
}

// ---------- straty na łączu: tc ----------

function tcCmd(c: OsCtx, root: boolean, args: string[], cmdText: string): CliResult {
  const os = 'linux';
  if (args[0] !== 'qdisc') return res(os, [e('symulator obsługuje tylko: tc qdisc …'), tip('sudo tc qdisc add dev GigabitEthernet0/0 root netem loss 20%')]);
  const act = args[1] ?? 'show';
  const k = args.indexOf('dev');
  const ifn = k >= 0 ? args[k + 1] : undefined;
  if (act === 'show' || act === 'ls') {
    const rows = c.d.ifaces
      .filter((i) => !i.tunnel && (!ifn || i.name === ifn))
      .map((i) => {
        const loss = linkAt(c.net, c.d.id, i.name)?.loss;
        return `qdisc ${loss ? 'netem' : 'fq_codel'} dev ${i.name} root${loss ? ` loss ${loss}%` : ''}`;
      });
    return res(os, rows.map(o));
  }
  const i = ifaceArg(c.d, ifn, os);
  if (Array.isArray(i)) return res(os, i);
  if (!root) return res(os, NEED_ROOT(cmdText));
  if (act === 'del' || act === 'delete') return res(os, simLines(c.sim(`interface ${i.name} loss 0`)));
  if (!['add', 'replace', 'change'].includes(act))
    return res(os, [e(`po „tc qdisc” symulator nie rozumie słowa „${act}”`), ...suggest(act, ['add', 'del', 'show'], [tip('add, del, show')])]);
  const lk = args.indexOf('loss');
  const pct = lk >= 0 ? /^(\d+(?:\.\d+)?)%?$/.exec(args[lk + 1] ?? '')?.[1] : undefined;
  if (!args.includes('netem') || !pct) return res(os, [e('podaj straty: root netem loss <n>%'), tip(`sudo tc qdisc add dev ${i.name} root netem loss 20%`)]);
  return res(os, simLines(c.sim(`interface ${i.name} loss ${Math.round(Number(pct))}`)));
}

// ---------- Windows: w32tm, echo do hosts, dir, type ----------

function w32tm(c: OsCtx, args: string[]): CliResult {
  const os = 'windows';
  const a = args.map((x) => x.toLowerCase());
  const SYN = [tip('w32tm /config /manualpeerlist:<serwer> /syncfromflags:manual /update'), tip('w32tm /resync'), tip('w32tm /query /status')];
  if (!c.packs.ntp) return res(os, [e('pakiet NTP jest wyłączony w tym projekcie')]);
  if (a.includes('/config')) {
    const pl = args.find((x) => /^\/manualpeerlist:/i.test(x));
    if (!pl) return res(os, [e('podaj serwer czasu: /manualpeerlist:<serwer>'), ...SYN]);
    const peer = pl
      .slice(pl.indexOf(':') + 1)
      .replace(/["']/g, '')
      .split(/[,\s]/)[0];
    if (!peer) return res(os, [e('podaj serwer czasu po dwukropku'), ...SYN]);
    c.d.ntpPeer = peer.toLowerCase();
    const tips = a.includes('/update') ? [] : [tip('ustawienie zacznie obowiązywać po dodaniu /update')];
    return res(os, [...dotted([['Serwer czasu', c.d.ntpPeer]]).map(o), ...tips, tip('synchronizacja: w32tm /resync')]);
  }
  if (a.includes('/resync')) {
    const comp = args.find((x) => /^\/computer:/i.test(x));
    if (comp) return res(os, [e('symulator synchronizuje tylko zegar tego komputera'), tip('w32tm /resync')]);
    if (!c.d.ntpPeer) return res(os, [e('nie ustawiono serwera czasu – komputer nie wie, z kim się synchronizować'), SYN[0]]);
    return res(os, simLines(c.sim(`ntp sync ${c.d.ntpPeer}`)));
  }
  if (a.includes('/query')) {
    if (a.includes('/peers') || a.includes('/source')) return res(os, dotted([['Serwer czasu', c.d.ntpPeer || '(nie ustawiono)']]).map(o));
    return res(os, dotted([['Serwer czasu', c.d.ntpPeer || '(nie ustawiono)'], ...clockRows(c)]).map(o));
  }
  return res(os, [e('nieobsługiwana składnia w32tm'), ...SYN]);
}

const WIN_HOSTS = /^(?:%systemroot%|%windir%|c:\\windows)\\system32\\drivers\\etc\\hosts$/i;

function winRedirect(c: OsCtx, raw: string): CliResult | null {
  const os = 'windows';
  const m = /^(echo(?:\.|\s+(.*?))|type\s+nul)\s*(>>?)\s*(\S+)$/i.exec(raw.trim());
  if (!m) return null;
  const file = m[4];
  if (!WIN_HOSTS.test(file))
    return res(os, [e(`w symulatorze można zapisywać tylko plik hosts (nie „${file}”)`), tip('C:\\Windows\\System32\\drivers\\etc\\hosts')]);
  if (!c.packs.dns) return res(os, [e('pakiet DNS jest wyłączony w tym projekcie')]);
  const text = m[2]?.trim() ?? '';
  const append = m[3] === '>>';
  const r = writeHosts(c, append ? [...hostsLines(c.d, os), text] : [text]);
  if (r.some((l) => l.kind === 'err')) return res(os, [...r, tip('np. echo 192.168.2.80 www.szkola.lab >> C:\\Windows\\System32\\drivers\\etc\\hosts')]);
  return res(os, [
    ...r,
    ...(append ? [] : [tip('> zastępuje cały plik – poprzednie wpisy zostały usunięte (dopisanie: >>)')]),
    tip('zawartość: type C:\\Windows\\System32\\drivers\\etc\\hosts'),
  ]);
}

/** polecenia-narzędzia trybu Windows; null – to nie jest żadne z nich */
export function runWindowsTools(c: OsCtx, verb: string, args: string[]): CliResult | null {
  const os = 'windows';
  const raw = c.line.trim();
  const gate = packGate(c, os, verb, WIN_TOOL_DOCS);
  if (gate && verb !== 'echo') return gate;
  if (/^(echo\b|echo\.|type\s+nul\b)/i.test(raw)) {
    const r = winRedirect(c, raw);
    if (r) return r;
    if (verb === 'echo' || verb === 'echo.') return res(os, [o(raw.replace(/^echo\.?\s?/i, ''))]);
  }
  switch (verb) {
    case 'curl':
      return fetchUrl(c, os, 'curl', args);
    case 'w32tm':
      return w32tm(c, args);
    case 'time':
    case 'date':
      if (args[0]?.toLowerCase() !== '/t')
        return res(os, [e('zmiany zegara w symulatorze robi synchronizacja NTP'), tip(`${verb} /t – wyświetlenie`), tip('w32tm /resync – synchronizacja')]);
      return res(os, dotted(clockRows(c)).map(o));
    case 'dir':
      return res(
        os,
        c.d.downloads.length
          ? cols(
              ['Plik', 'Rozmiar'],
              c.d.downloads.map((f) => [f.name, `${f.body.length} B`]),
            ).map(o)
          : [o('(brak plików – pobierz np. curl ftp://…)')],
      );
    case 'type': {
      const f = args.join(' ');
      if (WIN_HOSTS.test(f) || /^hosts$/i.test(f) || /\\etc\\hosts$/i.test(f)) return res(os, hostsLines(c.d, os).map(o));
      const dl = c.d.downloads.find((x) => x.name.toLowerCase() === f.toLowerCase());
      if (dl) return res(os, dl.body.split('\n').map(o));
      return res(os, [e(f ? `w symulatorze nie ma pliku „${f}”` : 'podaj plik'), tip('pliki: C:\\Windows\\System32\\drivers\\etc\\hosts oraz pobrane (dir)')]);
    }
  }
  return null;
}

/** potok albo echo (zapis do pliku, chpasswd, nc); null – to nie jest potok */
export function linuxPipeline(c: OsCtx, raw: string): CliResult | null {
  return splitPipe(raw).length > 1 || /^(sudo\s+)?echo\b/.test(raw) ? linuxPipe(c, raw) : null;
}

/** polecenia-narzędzia trybu Linux; null – to nie jest żadne z nich */
export function runLinuxTools(c: OsCtx, verb: string, args: string[], root: boolean, cmdText: string, _raw: string): CliResult | null {
  const os = 'linux';
  const gate = packGate(c, os, verb === 'netcat' ? 'nc' : verb, LINUX_TOOL_DOCS);
  if (gate) return gate;
  switch (verb) {
    case 'cat':
      return catCmd(c, args);
    case 'ls':
      return lsCmd(c, root, args, cmdText);
    case 'cd':
      return cdCmd(c, root, args);
    case 'nano':
      return nanoCmd(c, root, args, cmdText);
    case 'pwd':
      return res(os, [o(cwdOf(c.d))]);
    case 'sed':
      return sedCmd(c, root, args, cmdText);
    case 'rm':
      return rmCmd(c, root, args, cmdText);
    case 'curl':
    case 'wget':
      return fetchUrl(c, os, verb, args);
    case 'ntpdate': {
      if (!c.packs.ntp) return res(os, [e('pakiet NTP jest wyłączony w tym projekcie')]);
      const host = args.find((a) => !a.startsWith('-'));
      if (!host) return res(os, [e('podaj serwer czasu'), tip('sudo ntpdate ntp.szkola.lab')]);
      if (args.includes('-q')) return res(os, [e('samo zapytanie (-q) nie jest obsługiwane'), tip(`sudo ntpdate ${host}`)]);
      if (!root) return res(os, [e('zegar systemu może przestawić tylko administrator'), tip(`sudo ${cmdText}`)]);
      return res(os, simLines(c.sim(`ntp sync ${host}`)));
    }
    case 'timedatectl':
      if (args[0] && args[0] !== 'status')
        return res(os, [e(`timedatectl ${args[0]} – w symulatorze zegar ustawia synchronizacja NTP`), tip('sudo ntpdate <serwer>')]);
      return res(os, dotted(clockRows(c)).map(o));
    case 'date':
      return res(os, dotted(clockRows(c)).map(o));
    case 'nc':
    case 'netcat':
      return ncCmd(c, args, null);
    case 'nmcli':
      return nmcli(c, args);
    case 'sysctl':
      return sysctl(c, root, args, cmdText);
    case 'lp': {
      if (c.d.type !== 'pc') return res(os, [e('drukowanie w symulatorze jest z komputera')]);
      const k = args.indexOf('-h');
      const host = k >= 0 ? args[k + 1]?.replace(/:\d+$/, '') : undefined;
      const skip = new Set<number>();
      args.forEach((a, j) => {
        if (['-h', '-d', '-t', '-n'].includes(a)) skip.add(j).add(j + 1);
      });
      const file = args.find((a, j) => !skip.has(j) && !a.startsWith('-'));
      if (!host) return res(os, [e('podaj drukarkę: -h <adres drukarki>'), tip('lp -h 192.168.1.50 referat.pdf')]);
      return res(os, simLines(c.sim(`print ${host} doc ${file ?? 'dokument.pdf'}`)));
    }
    case 'tc':
      return tcCmd(c, root, args, cmdText);
    case 'hostnamectl': {
      if (!args[0] || args[0] === 'status') return res(os, dotted([['Nazwa komputera', c.d.name.toLowerCase()]]).map(o));
      if (args[0] !== 'set-hostname' || !args[1]) return res(os, [e('składnia: hostnamectl set-hostname <nazwa>')]);
      if (!root) return res(os, NEED_ROOT(cmdText));
      const r = c.sim(`set hostname ${args[1]}`);
      return res(os, r.error ? simLines(r) : dotted([['Nazwa komputera', c.d.name.toLowerCase()]]).map(o));
    }
    case 'systemctl':
      return systemctl(c, root, args, cmdText);
    case 'service':
      return systemctl(c, root, args, cmdText, true);
    case 'a2enmod':
    case 'a2dismod':
      return a2mod(c, verb, root, args, cmdText);
    case 'useradd':
    case 'adduser':
    case 'userdel':
    case 'deluser':
    case 'passwd':
    case 'getent':
      return accountCmd(c, verb === 'deluser' ? 'userdel' : verb, root, args, cmdText);
    case 'chpasswd':
      return res(os, [e('chpasswd czyta „login:hasło” z wejścia'), tip('echo "<login>:<hasło>" | sudo chpasswd')]);
    case 'openssl':
      return opensslCmd(c, root, args, cmdText);
    case 'tee':
      return res(os, [e('tee zapisuje to, co dostanie z potoku'), tip('echo "<tekst>" | sudo tee <plik>')]);
  }
  return null;
}

/** polecenia narzędzi, które wymagają sudo – do sprawdzenia „sudo <polecenie>” */
export const LINUX_TOOL_VERBS = new Set([
  'cat',
  'ls',
  'cd',
  'pwd',
  'nano',
  'sed',
  'rm',
  'curl',
  'wget',
  'ntpdate',
  'timedatectl',
  'date',
  'nc',
  'netcat',
  'nmcli',
  'sysctl',
  'lp',
  'tc',
  'hostnamectl',
  'systemctl',
  'service',
  'a2enmod',
  'a2dismod',
  'useradd',
  'adduser',
  'userdel',
  'deluser',
  'passwd',
  'getent',
  'chpasswd',
  'openssl',
  'tee',
  'echo',
  'head',
]);

// ---------- tłumaczenie poleceń okien na składnię systemu ----------

/**
 * Polecenie symulatora wysłane przez okno urządzenia → to samo w składni systemu urządzenia.
 * Wywoływać przed wykonaniem polecenia (np. „ip del” potrzebuje bieżącego prefiksu).
 * Zwraca null dla urządzeń bez systemu (router, przełącznik, drukarka) i '' gdy w wierszu poleceń nie ma odpowiednika.
 */
export function simToOs(d: Device, line: string): string | null {
  if (isSlupki(d)) return simToSlupki(d, line);
  const os = d.type === 'pc' || d.type === 'server' ? (d.os === 'linux' ? 'linux' : d.os === 'windows' ? 'windows' : null) : null;
  if (!os) return null;
  const w = os === 'windows';
  const t = line.trim().split(/\s+/);
  const [v, a0, a1, a2] = t;
  const flag6 = t.includes('-6') ? ' -6' : '';
  const ifn = d.ifaces[0]?.name ?? 'GigabitEthernet0/0';
  const kv = (k: string) => {
    const i = t.indexOf(k);
    return i >= 0 ? t[i + 1] : undefined;
  };
  const q = (s: string) => `"${s.replace(/"/g, "'")}"`;
  switch (v) {
    case 'os':
    case 'ports':
      // system i karty sieciowe to wyposażenie komputera, nie polecenie
      return '';
    case 'set':
      if (a0 === 'hostname') return w ? '' : `sudo hostnamectl set-hostname ${a1}`;
      if (a0 === 'certificate')
        return `sudo openssl req -x509 -newkey rsa:2048 -nodes -subj "/CN=${a1}" -keyout /etc/ssl/private/serwer.key -out /etc/ssl/certs/serwer.crt`;
      if (a0 === 'mail-domain') return `echo ${q(a1)} | sudo tee /etc/mailname`;
      return '';
    case 'interface': {
      if (a1 === 'up' || a1 === 'down')
        return w ? `netsh interface set interface ${a0} admin=${a1 === 'up' ? 'enabled' : 'disabled'}` : `sudo ip link set ${a0} ${a1}`;
      if (a1 === 'loss') return w ? '' : Number(a2) ? `sudo tc qdisc replace dev ${a0} root netem loss ${a2}%` : `sudo tc qdisc del dev ${a0} root`;
      return '';
    }
    case 'ip': {
      if (a0 === 'add') {
        const [addr, pfx] = (a1 ?? '').split('/');
        const dev = kv('dev') ?? ifn;
        if (fam(addr) === 6) return w ? `netsh interface ipv6 add address ${dev} ${a1}` : `sudo ip -6 addr add ${a1} dev ${dev}`;
        return w ? `netsh interface ip set address ${dev} static ${addr} ${prefixMask(Number(pfx))}` : `sudo ip addr add ${a1} dev ${dev}`;
      }
      if (a0 === 'del') {
        const i = d.ifaces.find((x) => x.ip === a1 || x.ip6.some((y) => y.addr === a1)) ?? d.ifaces[0];
        if (fam(a1) === 6) {
          const p = i.ip6.find((y) => y.addr === a1)?.prefix ?? 64;
          return w ? `netsh interface ipv6 delete address ${i.name} ${a1}` : `sudo ip -6 addr del ${a1}/${p} dev ${i.name}`;
        }
        return w ? `netsh interface ip delete address ${i.name} ${a1}` : `sudo ip addr del ${a1}/${maskToPrefix(i.mask) ?? 24} dev ${i.name}`;
      }
      return '';
    }
    case 'route': {
      const gw = kv('via');
      if (a0 === 'add' && a1 === 'default' && gw) {
        if (fam(gw) === 6) return w ? `netsh interface ipv6 add route ::/0 ${ifn} ${gw}` : `sudo ip -6 route add default via ${gw}`;
        return w ? `route add 0.0.0.0 mask 0.0.0.0 ${gw}` : `sudo ip route add default via ${gw}`;
      }
      if (a0 === 'del' && a1 === 'default')
        return w ? (flag6 ? `netsh interface ipv6 delete route ::/0 ${ifn}` : 'route delete 0.0.0.0') : `sudo ip${flag6} route del default`;
      return '';
    }
    case 'dns':
      if (a0 === 'set') return w ? `netsh interface ip set dns ${ifn} static ${a1}` : `echo "nameserver ${a1}" | sudo tee /etc/resolv.conf`;
      if (a0 === 'flush') return w ? 'ipconfig /flushdns' : 'resolvectl flush-caches';
      return '';
    case 'dhcp-client':
      if (a0 === 'start') return w ? 'ipconfig /renew' : `sudo dhclient ${ifn}`;
      if (a0 === 'release') return w ? 'ipconfig /release' : `sudo dhclient -r ${ifn}`;
      return '';
    case 'ipv6':
      return w
        ? `netsh interface ipv6 set interface ${ifn} routerdiscovery=${a1 === 'off' ? 'disabled' : 'enabled'}`
        : `sudo sysctl -w net.ipv6.conf.${ifn}.autoconf=${a1 === 'off' ? 0 : 1}`;
    case 'arp':
      return w ? 'arp -d' : 'sudo ip neigh flush all';
    case 'neighbors':
      return w ? 'netsh interface ipv6 delete neighbors' : 'sudo ip -6 neigh flush all';
    case 'hosts':
      if (a0 === 'add') return w ? `echo ${a2} ${a1} >> C:\\Windows\\System32\\drivers\\etc\\hosts` : `echo "${a2} ${a1}" | sudo tee -a /etc/hosts`;
      if (a0 === 'del') return w ? '' : `sudo sed -i '/${a1.replace(/\./g, '\\.')}/d' /etc/hosts`;
      return w ? 'type C:\\Windows\\System32\\drivers\\etc\\hosts' : 'cat /etc/hosts';
    case 'ping': {
      const n = kv('count') ?? '4';
      return w ? `ping ${a0} -n ${n}${flag6}` : `ping -c ${n}${flag6} ${a0}`;
    }
    case 'trace':
      return w ? `tracert${flag6} ${a0}` : `traceroute${flag6} ${a0}`;
    case 'nslookup':
      return w ? `nslookup -type=${a1 ?? 'A'} ${a0}` : `dig ${a0} ${a1 ?? 'A'}`;
    case 'ntp':
      return w ? `w32tm /config /manualpeerlist:${a1} /syncfromflags:manual /update && w32tm /resync` : `sudo ntpdate ${a1}`;
    case 'tcp-send':
    case 'udp-send':
      return w ? '' : `head -c ${kv('size') ?? 4000} /dev/zero | nc${v === 'udp-send' ? ' -u' : ''}${flag6} ${a0} ${kv('port') ?? 9}`;
    case 'dot1x':
      if (w) return '';
      if (a0 === 'logoff') return `nmcli connection down ${ifn}`;
      return `nmcli connection modify ${ifn} 802-1x.eap md5 802-1x.identity ${kv('user')} 802-1x.password ${kv('pass')} && nmcli connection up ${ifn}`;
    case 'print':
      return w ? '' : `lp -h ${a0} ${kv('doc') ?? 'dokument.pdf'}`;
    case 'http':
    case 'https': {
      const path = a1 && a1.startsWith('/') ? a1 : '/';
      return `curl${flag6} ${v}://${a0}${path}`;
    }
    case 'ftp': {
      const user = kv('user');
      const pass = kv('pass');
      return `curl${flag6} ftp://${user}:${pass}@${a0}/${a1 === 'get' ? a2 : ''}`;
    }
    case 'mail':
      return '';
    case 'service': {
      const s = a0 as ServiceName;
      const unit = UNIT_OF[s];
      if (!unit) return '';
      if (s === 'https') return `sudo ${a1 === 'on' ? 'a2enmod' : 'a2dismod'} ssl`;
      return `sudo systemctl ${a1 === 'on' ? 'start' : 'stop'} ${unit}`;
    }
    case 'dns-record': {
      const name = a1 ?? '';
      const z = zoneOf(d, name);
      const rel = name === z ? '@' : name.endsWith(`.${z}`) ? name.slice(0, -(z.length + 1)) : `${name}.`;
      if (a0 === 'del') return `sudo sed -i '/^${rel.replace(/\./g, '\\.')}\\s.*${a2 ?? ''}/d' /etc/bind/db.${z}`;
      return `echo "${rel} IN ${a2} ${a2 === 'MX' ? `10 ${t[4]}.` : t[4]}" | sudo tee -a /etc/bind/db.${z}`;
    }
    case 'web': {
      const file = `/var/www/html/${webName(a1 ?? '/')}`;
      return a0 === 'del' ? `sudo rm ${file}` : `echo ${q(t.slice(3).join(' '))} | sudo tee ${file}`;
    }
    case 'ftp-file':
      return a0 === 'del' ? `sudo rm /srv/ftp/${a1}` : `echo ${q(t.slice(3).join(' '))} | sudo tee /srv/ftp/${a1}`;
    case 'user':
      if (a0 === 'del') return `sudo userdel ${a1}`;
      return d.users.some((u) => u.name === a1) ? `echo "${a1}:${a2}" | sudo chpasswd` : `sudo useradd -m ${a1} && echo "${a1}:${a2}" | sudo chpasswd`;
    case 'dhcp-server': {
      if (a0 === 'del') {
        const p = d.pools.find((x) => x.name === a1);
        return p ? `sudo sed -i '/subnet ${p.network.replace(/\./g, '\\.')} /d' /etc/dhcp/dhcpd.conf` : '';
      }
      const [net, pfx] = (kv('net') ?? '').split('/');
      const [from, to] = (kv('range') ?? '').split('-');
      const dns = kv('dns');
      return `echo "subnet ${net} netmask ${prefixMask(Number(pfx))} { range ${from} ${to}; option routers ${kv('gw')};${dns ? ` option domain-name-servers ${dns};` : ''} }" | sudo tee -a /etc/dhcp/dhcpd.conf`;
    }
    case 'dns64':
      return a0 === 'disable'
        ? "sudo sed -i '/dns64/d' /etc/bind/named.conf.options"
        : `echo "dns64 ${kv('prefix') ?? '64:ff9b::/96'} { clients { any; }; };" | sudo tee -a /etc/bind/named.conf.options`;
  }
  return '';
}

const prefixMask = (p: number) => (Number.isInteger(p) && p >= 0 && p <= 32 ? prefixToMask(p) : '255.255.255.0');
