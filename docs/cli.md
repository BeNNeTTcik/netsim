# Polecenia w terminalu


Polecenia w terminalu zależą od urządzenia:

- **komputer** działa w systemie **Okienka** (domyślnie) albo **Pingwinek** – wybór w oknie komputera (pole „System”) albo poleceniem `os okienka` / `os pingwinek`;
- **serwer** działa zawsze w **Pingwinku**;
- **router i przełącznik** działają w stylu **Słupki** – z poziomami dostępu (`enable`, `configure terminal`);
- **drukarka** ma prosty język poleceń symulatora.

Polecenia są wzorowane na znanych narzędziach systemowych i sieciowych, ale wyniki i komunikaty mają własny układ:

- każda odpowiedź zaczyna się wierszem `styl systemu Okienka [][]`, `styl systemu Pingwinek (*)>` albo `styl systemu Słupki |.|.|` i pustym wierszem;
- wartości są wypisywane jako `etykieta -------: wartość` – dwukropki stoją w jednej kolumnie;
- błąd to wiersz `błąd: …`, pod nim `sugestia: …` (np. „czy masz na myśli …” przy literówce), a na końcu `pomoc: help <polecenie>`;
- wskazówki po udanym poleceniu stoją pod wynikiem, po pustym wierszu.

Widoczne są tylko polecenia z włączonych **pakietów protokołów** (menu „Pakiety”). `help` pokazuje listę poleceń urządzenia,
`help <polecenie>` – opis i składnię z wyjaśnieniem każdej postaci. **Tab** uzupełnia polecenie, strzałki ↑/↓ przywołują
poprzednie. Kilka poleceń można połączyć: `polecenie1 && polecenie2` (drugie wykona się tylko po powodzeniu pierwszego).

Przykłady poniżej pochodzą z prawdziwego przebiegu symulatora (scenariusz „Serwer i usługi sieciowe”: PC1 w Okienkach,
PC2 w Pingwinku, serwer SRV1). Polecenia wpisywane jedno po drugim zmieniają stan sieci, tak jak u ucznia.

Każda zmiana w oknie urządzenia ma odpowiednik w wierszu poleceń – stopka okna pokazuje go w składni systemu urządzenia
(na routerze i przełączniku – jako ciąg poleceń Słupków, np. `configure terminal · interface eth0 · no shutdown`).
Kilka czynności (poczta, drukowanie i 802.1X w Okienkach) jest dostępnych tylko w oknie.

<!-- początek: generowane przez packages/engine/tests/cli-docs.ts – nie edytuj ręcznie -->

## Komputer – Okienka

### ipconfig

**Pomoc**

```text
C:\Users\uczen> help ipconfig
styl systemu Okienka [][]

Pokazuje, jak karta sieciowa komputera jest ustawiona, pozwala oddać albo odświeżyć adres z serwera DHCP i zajrzeć do zapamiętanych odpowiedzi DNS.

  ipconfig              - podstawowe informacje dotyczące interfejsów.
  ipconfig /all         - dokładne informacje dotyczące interfejsów.
  ipconfig /release     - zwolnienie adresu IP przypisanego przez DHCP – efekt: pusta konfiguracja interfejsu.
  ipconfig /renew       - pobranie adresu IP przy pomocy DHCP.
  ipconfig /flushdns    - czyszczenie pamięci podręcznej DNS na komputerze.
  ipconfig /displaydns  - wyświetlenie pamięci podręcznej DNS komputera.
```

**Przykłady wyników**

```text
C:\Users\uczen> ipconfig
styl systemu Okienka [][]

Adapter GigabitEthernet0/0:
Link-local IPv6 Address -------: fe80::49:a9ff:fed7:749f
IPv4 Address ------------------: 192.168.1.100
Subnet Mask -------------------: 255.255.255.0
Default Gateway ---------------: 192.168.1.1

C:\Users\uczen> ipconfig /all
styl systemu Okienka [][]

Host Name ---------------------: PC1

Adapter GigabitEthernet0/0:
MAC Address -------------------: 02:49:A9:D7:74:9F
Address Source ----------------: DHCP
IPv4 Address ------------------: 192.168.1.100
Subnet Mask -------------------: 255.255.255.0
Default Gateway ---------------: 192.168.1.1
DNS Server --------------------: 192.168.1.10
Link-local IPv6 Address -------: fe80::49:a9ff:fed7:749f

C:\Users\uczen> ipconfig /displaydns
styl systemu Okienka [][]

DNS Cache:
(pamięć podręczna DNS jest pusta)

C:\Users\uczen> ipconfig /flushdns
styl systemu Okienka [][]

Pamięć podręczna DNS ----------: 0 wpisów usunięto

C:\Users\uczen> ipconfig /release
styl systemu Okienka [][]

Adapter GigabitEthernet0/0:
Link-local IPv6 Address -------: fe80::49:a9ff:fed7:749f
IPv4 Address ------------------:
Subnet Mask -------------------:
Default Gateway ---------------:

C:\Users\uczen> ipconfig /renew
styl systemu Okienka [][]

GigabitEthernet0/0: wysłanie DHCP DISCOVER

po zakończeniu sprawdź adres: ipconfig

DHCP: wysyłam DHCPDISCOVER (xid=0x328c5253)
DHCP: oferta 192.168.1.100 od 192.168.1.10, wysyłam DHCPREQUEST
DHCP: przydzielono 192.168.1.100/24, brama 192.168.1.1, DNS 192.168.1.10, dzierżawa 86400 s
```

**Błędy i podpowiedzi**

```text
C:\Users\uczen> ipconfig /xyz
styl systemu Okienka [][]

błąd: ipconfig nie ma opcji „/xyz”

pomoc: help ipconfig
```

```text
C:\Users\uczen> ipconfig /renow
styl systemu Okienka [][]

błąd: ipconfig nie ma opcji „/renow”
sugestia: czy masz na myśli „/renew”

pomoc: help ipconfig
```

### ping

**Pomoc**

```text
C:\Users\uczen> help ping
styl systemu Okienka [][]

Sprawdza, czy drugi komputer odpowiada: wysyła mu kilka próśb o echo (ICMP) i liczy, ile odpowiedzi wróciło.

  ping <host> [-n <liczba>] [-4 | -6]  - sprawdzenie łączności z hostem; -n ustala, ile razy pytamy (bez -n – 4 razy), -4 / -6 wybiera IPv4 albo IPv6.
```

**Przykłady wyników**

```text
C:\Users\uczen> ping 192.168.1.10 -n 2
styl systemu Okienka [][]

PING 192.168.1.10: 2 × ICMP Echo Request
odpowiedź od 192.168.1.10: seq=1 ttl=64 czas=8
odpowiedź od 192.168.1.10: seq=2 ttl=64 czas=4
--- 192.168.1.10: wysłano 2, odebrano 2, utracono 0% ---

C:\Users\uczen> ping www.szkola.lab -n 1
styl systemu Okienka [][]

PING www.szkola.lab (192.168.1.10): 1 × ICMP Echo Request
odpowiedź od 192.168.1.10: seq=1 ttl=64 czas=4
--- 192.168.1.10: wysłano 1, odebrano 1, utracono 0% ---
```

**Błędy i podpowiedzi**

```text
C:\Users\uczen> ping
styl systemu Okienka [][]

błąd: podaj adres albo nazwę
sugestia: ping <host> [-n <liczba>]

pomoc: help ping
```

```text
C:\Users\uczen> ping 192.168.1.10 -t
styl systemu Okienka [][]

błąd: opcja „-t” (ping bez końca) nie jest obsługiwana
sugestia: liczbę prób ustawisz opcją: -n <liczba>

pomoc: help ping
```

```text
C:\Users\uczen> ping 192.168.1.10 -n 50
styl systemu Okienka [][]

błąd: po -n wpisz, ile razy pytać – od 1 do 20
sugestia: ping <host> -n 4

pomoc: help ping
```

### tracert

**Pomoc**

```text
C:\Users\uczen> help tracert
styl systemu Okienka [][]

Pokazuje, przez które routery idzie pakiet: każda kolejna sonda może przejść o jeden router dalej, a router, na którym się zatrzyma, zgłasza się nadawcy.

  tracert <host> [-4 | -6]  - lista routerów na drodze do hosta.
```

**Przykłady wyników**

```text
C:\Users\uczen> tracert 192.168.1.10
styl systemu Okienka [][]

TRACE 192.168.1.10 (maks. 8 skoków)
 1  192.168.1.10     czas=4  ← cel
Śledzenie zakończone.
```

**Błędy i podpowiedzi**

```text
C:\Users\uczen> tracert
styl systemu Okienka [][]

błąd: podaj adres albo nazwę
sugestia: tracert <host>

pomoc: help tracert
```

### nslookup

**Pomoc**

```text
C:\Users\uczen> help nslookup
styl systemu Okienka [][]

Pyta serwer DNS zapisany w ustawieniach karty, jaki adres ma podana nazwa. Wpisów z pliku hosts nie bierze pod uwagę.

  nslookup <nazwa>             - jaki adres IPv4 ma nazwa.
  nslookup -type=AAAA <nazwa>  - jaki adres IPv6 ma nazwa.
  nslookup -type=MX <nazwa>    - który serwer odbiera pocztę dla domeny.
```

**Przykłady wyników**

```text
C:\Users\uczen> nslookup www.szkola.lab
styl systemu Okienka [][]

Serwer: 192.168.1.10
DNS: www.szkola.lab (A) → 192.168.1.10 – z pamięci podręcznej, bez zapytania
www.szkola.lab  A  192.168.1.10

C:\Users\uczen> nslookup -type=MX szkola.lab
styl systemu Okienka [][]

Serwer: 192.168.1.10
szkola.lab  MX  mail.szkola.lab
```

**Błędy i podpowiedzi**

```text
C:\Users\uczen> nslookup
styl systemu Okienka [][]

błąd: podaj nazwę do sprawdzenia
sugestia: nslookup <nazwa>

pomoc: help nslookup
```

```text
C:\Users\uczen> nslookup -type=TXT szkola.lab
styl systemu Okienka [][]

błąd: serwer DNS w symulatorze przechowuje tylko wpisy A, AAAA i MX – „TXT” do nich nie należy
sugestia: typy: A, AAAA, MX

pomoc: help nslookup
```

```text
C:\Users\uczen> nslookup www.szkola.lab 8.8.8.8
styl systemu Okienka [][]

błąd: symulator pyta zawsze serwer DNS ustawiony na karcie – innego serwera nie można podać w poleceniu
sugestia: zmiana serwera DNS: netsh interface ip set dns GigabitEthernet0/0 static <adres>

pomoc: help nslookup
```

### arp

**Pomoc**

```text
C:\Users\uczen> help arp
styl systemu Okienka [][]

Pokazuje, które adresy IP komputer zdążył już powiązać z adresami MAC sąsiadów, i pozwala tę pamięć wyczyścić – wtedy komputer zapyta sąsiadów od nowa.

  arp -a            - podgląd zapamiętanych par IP – MAC.
  arp -d [<adres>]  - zapomnienie jednej pary (z adresem) albo wszystkich (bez adresu).
```

**Przykłady wyników**

```text
C:\Users\uczen> arp -a
styl systemu Okienka [][]

Adapter GigabitEthernet0/0 (192.168.1.100):
IP Address    MAC Address
192.168.1.10  02:47:46:69:74:9E

C:\Users\uczen> arp -d
styl systemu Okienka [][]

Tablica ARP -------------------: 1 wpis usunięto
```

**Błędy i podpowiedzi**

```text
C:\Users\uczen> arp
styl systemu Okienka [][]

błąd: podaj opcję
sugestia: arp -a – wyświetlenie tablicy
sugestia: arp -d [<adres>] – usunięcie wpisu albo wszystkich

pomoc: help arp
```

```text
C:\Users\uczen> arp -d 192.168.1.99
styl systemu Okienka [][]

błąd: w tablicy ARP nie ma adresu 192.168.1.99
sugestia: wpisy: arp -a

pomoc: help arp
```

### route

**Pomoc**

```text
C:\Users\uczen> help route
styl systemu Okienka [][]

Pokazuje, dokąd komputer wysyła pakiety: do własnej sieci bezpośrednio, do pozostałych – przez bramę. W symulatorze komputer ma tylko trasę domyślną.

  route print                             - podgląd, którędy wychodzą pakiety.
  route add 0.0.0.0 mask 0.0.0.0 <brama>  - wskazanie routera, przez który komputer wychodzi poza swoją sieć.
  route delete 0.0.0.0                    - komputer przestaje wysyłać pakiety poza swoją sieć.
```

**Przykłady wyników**

```text
C:\Users\uczen> route print
styl systemu Okienka [][]

IPv4 Routes:
Destination  Mask           Next Hop     Adapter
192.168.1.0  255.255.255.0  direct       GigabitEthernet0/0
0.0.0.0      0.0.0.0        192.168.1.1  GigabitEthernet0/0

IPv6 Routes:
(brak tras)

C:\Users\uczen> route delete 0.0.0.0
styl systemu Okienka [][]

Usunięto bramę IPv4.

C:\Users\uczen> route add 0.0.0.0 mask 0.0.0.0 192.168.1.1
styl systemu Okienka [][]

Brama domyślna IPv4: 192.168.1.1
```

**Błędy i podpowiedzi**

```text
C:\Users\uczen> route add 10.0.0.0 mask 255.0.0.0 192.168.1.1
styl systemu Okienka [][]

błąd: komputer w symulatorze obsługuje tylko trasę domyślną (0.0.0.0 mask 0.0.0.0)
sugestia: route add 0.0.0.0 mask 0.0.0.0 192.168.1.1

pomoc: help route
```

```text
C:\Users\uczen> route prnt
styl systemu Okienka [][]

błąd: route nie ma polecenia „prnt”
sugestia: czy masz na myśli „print”

pomoc: help route
```

### netsh

**Pomoc**

```text
C:\Users\uczen> help netsh
styl systemu Okienka [][]

Zmienia ustawienia karty sieciowej z wiersza poleceń: adres i maskę, bramę, serwer DNS, adresy IPv6 i to, czy karta w ogóle działa.

  netsh interface ip set address <if> static <adres> <maska> [<brama>]
                                                - adres, maska i brama wpisane na stałe.
  netsh interface ip set address <if> dhcp      - adres przydzieli serwer DHCP.
  netsh interface ip set dns <if> static <adres>
                                                - serwer DNS wpisany na stałe.
  netsh interface ip set dns <if> dhcp          - serwer DNS poda serwer DHCP.
  netsh interface ipv6 add address <if> <adres IPv6>[/<prefiks>]
                                                - dodatkowy adres IPv6 (bez prefiksu symulator przyjmie /64).
  netsh interface ipv6 add route ::/0 <if> <brama>
                                                - router, przez który wychodzą pakiety IPv6 poza sieć.
  netsh interface ipv6 set interface <if> routerdiscovery=enabled | disabled
                                                - czy karta ma sama zbudować adres IPv6 z ogłoszeń routera (SLAAC).
  netsh interface ipv6 show neighbors           - podgląd sąsiadów IPv6 poznanych przez NDP.
  netsh interface ipv6 delete neighbors         - zapomnienie sąsiadów IPv6 – komputer znowu zapyta o ich adresy MAC.
  netsh interface ip delete address <if> <adres>
                                                - zabranie karcie adresu IPv4.
  netsh interface set interface <if> admin=enabled | admin=disabled
                                                - karta działa albo jest odłączona programowo.
```

**Przykłady wyników**

```text
C:\Users\uczen> netsh interface ip set address GigabitEthernet0/0 static 192.168.1.20 255.255.255.0 192.168.1.1
styl systemu Okienka [][]

GigabitEthernet0/0: 192.168.1.20/24 (sieć 192.168.1.0, broadcast 192.168.1.255)
Brama domyślna IPv4: 192.168.1.1

C:\Users\uczen> netsh interface ip set dns GigabitEthernet0/0 static 192.168.1.10
styl systemu Okienka [][]

Serwer DNS: 192.168.1.10

C:\Users\uczen> netsh interface ip set address GigabitEthernet0/0 dhcp
styl systemu Okienka [][]

GigabitEthernet0/0: wysłanie DHCP DISCOVER

po zakończeniu sprawdź adres: ipconfig

DHCP: wysyłam DHCPDISCOVER (xid=0x3fc53ae)
DHCP: oferta 192.168.1.100 od 192.168.1.10, wysyłam DHCPREQUEST
DHCP: przydzielono 192.168.1.100/24, brama 192.168.1.1, DNS 192.168.1.10, dzierżawa 86400 s

C:\Users\uczen> netsh interface ipv6 show neighbors
styl systemu Okienka [][]

(brak sąsiadów IPv6)

C:\Users\uczen> netsh interface ipv6 delete neighbors
styl systemu Okienka [][]

Sąsiedzi IPv6 -----------------: 0 usunięto
```

**Błędy i podpowiedzi**

```text
C:\Users\uczen> netsh interface ip set address Ethernet static 192.168.1.20 255.255.255.0
styl systemu Okienka [][]

błąd: komputer nie ma karty o nazwie „Ethernet”
sugestia: karty tego komputera: GigabitEthernet0/0 (ipconfig)

pomoc: help netsh
```

```text
C:\Users\uczen> netsh interface ip set address GigabitEthernet0/0 static 192.168.1.20 255.255.0.255
styl systemu Okienka [][]

błąd: „255.255.0.255” to nie jest poprawna maska
sugestia: np. 255.255.255.0 (/24)

pomoc: help netsh
```

```text
C:\Users\uczen> netsh wlan show profiles
styl systemu Okienka [][]

błąd: symulator obsługuje tylko netsh interface …
sugestia: netsh interface ip set address <karta> static <adres> <maska> [<brama>]
sugestia: netsh interface ip set address <karta> dhcp
sugestia: netsh interface ip set dns <karta> static <adres>
sugestia: netsh interface ipv6 add address <karta> <adres>/<prefiks>
sugestia: netsh interface ipv6 set interface <karta> routerdiscovery=enabled
sugestia: netsh interface set interface <karta> admin=enabled | admin=disabled

pomoc: help netsh
```

### hostname

**Pomoc**

```text
C:\Users\uczen> help hostname
styl systemu Okienka [][]

Wypisuje nazwę, pod jaką komputer występuje w sieci.

  hostname  - nazwa tego komputera.
```

**Przykłady wyników**

```text
C:\Users\uczen> hostname
styl systemu Okienka [][]

PC1
```

### type

**Pomoc**

```text
C:\Users\uczen> help type
styl systemu Okienka [][]

Pokazuje treść pliku tekstowego: hosts albo pliku pobranego z serwera FTP.

  type C:\Windows\System32\drivers\etc\hosts  - nazwy zapisane na stałe na tym komputerze.
  type <pobrany plik>                         - treść pliku pobranego z FTP.
```

**Przykłady wyników**

```text
C:\Users\uczen> type C:\Windows\System32\drivers\etc\hosts
styl systemu Okienka [][]

# plik hosts – nazwy przypisane na stałe na tym komputerze
127.0.0.1       localhost
```

**Błędy i podpowiedzi**

```text
C:\Users\uczen> type C:\plik.txt
styl systemu Okienka [][]

błąd: w symulatorze nie ma pliku „C:\plik.txt”
sugestia: pliki: C:\Windows\System32\drivers\etc\hosts oraz pobrane (dir)

pomoc: help type
```

### curl

**Pomoc**

```text
C:\Users\uczen> help curl
styl systemu Okienka [][]

Otwiera stronę WWW albo pobiera plik z serwera FTP i pokazuje, co przyszło. Gdy adres FTP kończy się „/”, dostaniesz spis plików.

  curl http://<host>/<ścieżka>              - strona WWW przesłana otwartym tekstem (HTTP).
  curl https://<host>/<ścieżka>             - strona WWW w szyfrowanym połączeniu (HTTPS).
  curl ftp://<login>:<hasło>@<host>/<plik>  - plik z FTP – login i hasło wpisane w adresie.
  curl -u <login>:<hasło> ftp://<host>/     - spis plików na serwerze FTP – login i hasło po -u.
```

**Przykłady wyników**

```text
C:\Users\uczen> curl http://www.szkola.lab/
styl systemu Okienka [][]

HTTP: otwieram http://www.szkola.lab/
DNS: www.szkola.lab (A) → 192.168.1.10 – z pamięci podręcznej, bez zapytania
HTTP: 200 OK, 193 B
  Witaj na serwerze szkolnym!
  Stronę wysłał serwer WWW – porównaj, jak wygląda w pakietach HTTP, a jak w HTTPS.

C:\Users\uczen> curl https://www.szkola.lab/
styl systemu Okienka [][]

HTTPS: otwieram https://www.szkola.lab/
DNS: www.szkola.lab (A) → 192.168.1.10 – z pamięci podręcznej, bez zapytania
HTTPS: certyfikat www.szkola.lab zgodny z adresem, połączenie szyfrowane
HTTPS: 200 OK, 193 B
  Witaj na serwerze szkolnym!
  Stronę wysłał serwer WWW – porównaj, jak wygląda w pakietach HTTP, a jak w HTTPS.

C:\Users\uczen> curl -u uczen:haslo123 ftp://ftp.szkola.lab/
styl systemu Okienka [][]

FTP: łączę się z ftp.szkola.lab jako uczen
  < 220 Serwer FTP gotowy
  < 331 Podaj hasło dla uczen
  < 230 Zalogowano
  < 229 Tryb pasywny (|||50598|)
  < 150 Otwieram połączenie danych
  < 226 Transfer zakończony
      49  zadanie.txt
  < 221 Do widzenia
```

**Błędy i podpowiedzi**

```text
C:\Users\uczen> curl
styl systemu Okienka [][]

błąd: podaj adres URL
sugestia: curl http://www.szkola.lab/

pomoc: help curl
```

```text
C:\Users\uczen> curl gopher://www.szkola.lab/
styl systemu Okienka [][]

błąd: symulator pobiera tylko strony WWW i pliki FTP – „gopher” to inny sposób przesyłania
sugestia: obsługiwane: http://, https://, ftp://

pomoc: help curl
```

### w32tm

**Pomoc**

```text
C:\Users\uczen> help w32tm
styl systemu Okienka [][]

Ustawia, z którym serwerem czasu (NTP) komputer porównuje zegar, wymusza porównanie i pokazuje, jak zegar wypadł.

  w32tm /config /manualpeerlist:<serwer> /syncfromflags:manual /update
                                                - wskazanie serwera czasu.
  w32tm /resync                                 - porównanie i poprawienie zegara teraz.
  w32tm /query /status                          - skąd komputer bierze czas i o ile się różni.
```

**Przykłady wyników**

```text
C:\Users\uczen> w32tm /config /manualpeerlist:ntp.szkola.lab /syncfromflags:manual /update
styl systemu Okienka [][]

Serwer czasu ------------------: ntp.szkola.lab

synchronizacja: w32tm /resync

C:\Users\uczen> w32tm /resync
styl systemu Okienka [][]

NTP: pytam ntp.szkola.lab o czas (zegar lokalny 07:58:24.709)
NTP: przesunięcie 95.431 s, opóźnienie 4 ms, stratum 1
NTP: zegar ustawiony na 2026-10-19 08:00:00.144

C:\Users\uczen> w32tm /query /status
styl systemu Okienka [][]

Serwer czasu ---------------------------------: ntp.szkola.lab
Czas urządzenia ------------------------------: 2026-10-19 08:00:00.000 (przy kroku 0)
Przesunięcie względem czasu wzorcowego -------: 0.000 s
```

**Błędy i podpowiedzi**

```text
C:\Users\uczen> w32tm /resync /computer:PC2
styl systemu Okienka [][]

błąd: symulator synchronizuje tylko zegar tego komputera
sugestia: w32tm /resync

pomoc: help w32tm
```

### echo

**Pomoc**

```text
C:\Users\uczen> help echo
styl systemu Okienka [][]

Zapisuje tekst do pliku hosts: „>>” dokleja wiersz na końcu, „>” kasuje stary plik i zapisuje nowy. „echo.” zapisuje pusty wiersz.

  echo <adres> <nazwa> >> C:\Windows\System32\drivers\etc\hosts
                                                - nowa nazwa dopisana na koniec pliku hosts.
  echo. > C:\Windows\System32\drivers\etc\hosts
                                                - plik hosts bez żadnych wpisów.
```

**Przykłady wyników**

```text
C:\Users\uczen> echo 192.168.1.10 intranet.szkola.lab >> C:\Windows\System32\drivers\etc\hosts
styl systemu Okienka [][]

zawartość: type C:\Windows\System32\drivers\etc\hosts

C:\Users\uczen> type C:\Windows\System32\drivers\etc\hosts
styl systemu Okienka [][]

# plik hosts – nazwy przypisane na stałe na tym komputerze
127.0.0.1       localhost
192.168.1.10    intranet.szkola.lab
```

**Błędy i podpowiedzi**

```text
C:\Users\uczen> echo 192.168.1.10 >> C:\Windows\System32\drivers\etc\hosts
styl systemu Okienka [][]

błąd: wpis „192.168.1.10” – po adresie podaj nazwę
sugestia: postać wpisu: <adres> <nazwa>
sugestia: np. echo 192.168.2.80 www.szkola.lab >> C:\Windows\System32\drivers\etc\hosts

pomoc: help echo
```

```text
C:\Users\uczen> echo test > C:\plik.txt
styl systemu Okienka [][]

błąd: w symulatorze można zapisywać tylko plik hosts (nie „C:\plik.txt”)
sugestia: C:\Windows\System32\drivers\etc\hosts

pomoc: help echo
```

### dir

**Pomoc**

```text
C:\Users\uczen> help dir
styl systemu Okienka [][]

Spis plików, które komputer ma u siebie – np. ściągniętych z FTP.

  dir  - pliki ucznia na tym komputerze.
```

**Przykłady wyników**

```text
C:\Users\uczen> dir
styl systemu Okienka [][]

(brak plików – pobierz np. curl ftp://…)
```

### time

**Pomoc**

```text
C:\Users\uczen> help time
styl systemu Okienka [][]

Pokazuje, co wskazuje zegar komputera (zegar ustawia synchronizacja NTP).

  time /t  - godzina na zegarze komputera.
  date /t  - dzień na zegarze komputera.
```

**Przykłady wyników**

```text
C:\Users\uczen> time /t
styl systemu Okienka [][]

Czas urządzenia ------------------------------: 2026-10-19 08:00:00.000 (przy kroku 0)
Przesunięcie względem czasu wzorcowego -------: 0.000 s

C:\Users\uczen> date /t
styl systemu Okienka [][]

Czas urządzenia ------------------------------: 2026-10-19 08:00:00.000 (przy kroku 0)
Przesunięcie względem czasu wzorcowego -------: 0.000 s
```

**Błędy i podpowiedzi**

```text
C:\Users\uczen> time 12:00
styl systemu Okienka [][]

błąd: zmiany zegara w symulatorze robi synchronizacja NTP
sugestia: time /t – wyświetlenie
sugestia: w32tm /resync – synchronizacja

pomoc: help time
```

### cls

**Pomoc**

```text
C:\Users\uczen> help cls
styl systemu Okienka [][]

Czyści ekran terminala – wcześniejsze wyniki znikają.

  cls  - pusty ekran terminala.
```

## Komputer i serwer – Pingwinek

Zmiany konfiguracji wymagają `sudo` – bez niego terminal odpowiada, że zwykły użytkownik może ustawienia tylko oglądać, i podpowiada poprawne polecenie.

### ip

**Pomoc**

```text
uczen@pc2:~$ help ip
styl systemu Pingwinek (*)>

Jedno polecenie do wszystkiego, co dotyczy kart: adresy (addr), stan kart (link), trasy (route) i znani sąsiedzi (neigh). Podgląd działa zawsze, zmiana – tylko przez sudo.

  ip addr [show [dev <if>]]               - adresy na kartach (dev – tylko wskazana karta).
  ip addr add <adres>/<prefiks> dev <if>  - nowy adres na karcie.
  ip addr del <adres>/<prefiks> dev <if>  - zabranie karcie adresu.
  ip addr flush dev <if>                  - zabranie karcie wszystkich adresów.
  ip link [show]                          - czy karty są włączone i mają kabel.
  ip link set <if> up | down              - karta działa albo jest odłączona programowo.
  ip route [show]                         - którędy wychodzą pakiety IPv4.
  ip -6 route [show]                      - którędy wychodzą pakiety IPv6.
  ip route add default via <brama>        - wskazanie routera do pozostałych sieci.
  ip route del default                    - komputer przestaje wysyłać pakiety poza swoją sieć.
  ip neigh [show]                         - sąsiedzi, których MAC komputer już zna (ARP i NDP).
  ip neigh flush all                      - zapomnienie wszystkich sąsiadów.
```

**Przykłady wyników**

```text
uczen@pc2:~$ ip addr
styl systemu Pingwinek (*)>

1: GigabitEthernet0/0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP
    link/ether 02:eb:14:0a:74:a0 brd ff:ff:ff:ff:ff:ff
    inet 192.168.1.101/24 brd 192.168.1.255 scope global dynamic GigabitEthernet0/0
    inet6 fe80::eb:14ff:fe0a:74a0/64 scope link

uczen@pc2:~$ ip route
styl systemu Pingwinek (*)>

default via 192.168.1.1 dev GigabitEthernet0/0
192.168.1.0/24 dev GigabitEthernet0/0 proto kernel scope link src 192.168.1.101

uczen@pc2:~$ ip neigh
styl systemu Pingwinek (*)>

(brak wpisów)

uczen@pc2:~$ sudo ip link set GigabitEthernet0/0 down
styl systemu Pingwinek (*)>

GigabitEthernet0/0: wyłączony (stan łącza: wyłączony)

uczen@pc2:~$ sudo ip link set GigabitEthernet0/0 up
styl systemu Pingwinek (*)>

GigabitEthernet0/0: włączony (stan łącza: aktywny)
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ ip addr add 192.168.1.50/24 dev GigabitEthernet0/0
styl systemu Pingwinek (*)>

błąd: to polecenie zmienia ustawienia systemu, a zwykły użytkownik może je tylko oglądać
sugestia: sudo ip addr add 192.168.1.50/24 dev GigabitEthernet0/0

pomoc: help ip
```

```text
uczen@pc2:~$ ip adr
styl systemu Pingwinek (*)>

błąd: „adr” – po ip wpisz, czym chcesz się zająć: adresami, kartami, trasami albo sąsiadami
sugestia: czy masz na myśli „addr”

pomoc: help ip
```

```text
uczen@pc2:~$ ip route sho
styl systemu Pingwinek (*)>

błąd: po „ip route” symulator nie rozumie słowa „sho”
sugestia: czy masz na myśli „show”

pomoc: help ip
```

```text
uczen@pc2:~$ sudo ip route add 10.0.0.0/8 via 192.168.1.1
styl systemu Pingwinek (*)>

błąd: komputer w symulatorze obsługuje tylko trasę domyślną (default)
sugestia: sudo ip route add default via <brama>

pomoc: help ip
```

### ping

**Pomoc**

```text
uczen@pc2:~$ help ping
styl systemu Pingwinek (*)>

Sprawdza, czy drugi komputer odpowiada: wysyła mu prośby o echo (ICMP) i liczy odpowiedzi. W symulatorze bez -c wysyła 4 prośby i kończy.

  ping [-c <liczba>] [-4 | -6] <host>  - sprawdzenie łączności z hostem; -c ustala, ile razy pytamy, -4 / -6 wybiera IPv4 albo IPv6.
```

**Przykłady wyników**

```text
uczen@pc2:~$ ping -c 2 192.168.1.10
styl systemu Pingwinek (*)>

PING 192.168.1.10: 2 × ICMP Echo Request
odpowiedź od 192.168.1.10: seq=1 ttl=64 czas=8
odpowiedź od 192.168.1.10: seq=2 ttl=64 czas=4
--- 192.168.1.10: wysłano 2, odebrano 2, utracono 0% ---
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ ping
styl systemu Pingwinek (*)>

błąd: podaj adres albo nazwę
sugestia: ping [-c <liczba>] <host>

pomoc: help ping
```

```text
uczen@pc2:~$ ping -x 192.168.1.10
styl systemu Pingwinek (*)>

błąd: symulator nie zna opcji „-x”
sugestia: obsługiwane opcje: -c <liczba>, -4, -6

pomoc: help ping
```

### traceroute

**Pomoc**

```text
uczen@pc2:~$ help traceroute
styl systemu Pingwinek (*)>

Pokazuje, przez które routery idzie pakiet: każda kolejna sonda może przejść o jeden router dalej, a router, na którym się zatrzyma, zgłasza się nadawcy.

  traceroute [-4 | -6] <host>  - lista routerów na drodze do hosta.
```

**Przykłady wyników**

```text
uczen@pc2:~$ traceroute 192.168.1.10
styl systemu Pingwinek (*)>

TRACE 192.168.1.10 (maks. 8 skoków)
 1  192.168.1.10     czas=4  ← cel
Śledzenie zakończone.
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ traceroute
styl systemu Pingwinek (*)>

błąd: podaj adres albo nazwę
sugestia: traceroute <host>

pomoc: help traceroute
```

### tracepath

**Pomoc**

```text
uczen@pc2:~$ help tracepath
styl systemu Pingwinek (*)>

Pokazuje drogę pakietu tak samo jak traceroute.

  tracepath [-4 | -6] <host>  - lista routerów na drodze do hosta.
```

**Przykłady wyników**

```text
uczen@pc2:~$ tracepath 192.168.1.10
styl systemu Pingwinek (*)>

TRACE 192.168.1.10 (maks. 8 skoków)
 1  192.168.1.10     czas=4  ← cel
Śledzenie zakończone.
```

### dhclient

**Pomoc**

```text
uczen@pc2:~$ help dhclient
styl systemu Pingwinek (*)>

Prosi serwer DHCP o adres dla karty albo oddaje adres, który karta od niego dostała. Tylko przez sudo.

  dhclient <if>     - prośba o adres do serwera DHCP.
  dhclient -r <if>  - oddanie adresu serwerowi DHCP.
```

**Przykłady wyników**

```text
uczen@pc2:~$ sudo dhclient -r GigabitEthernet0/0
styl systemu Pingwinek (*)>

GigabitEthernet0/0: adres z DHCP zwolniony

stan karty: ip addr

uczen@pc2:~$ sudo dhclient GigabitEthernet0/0
styl systemu Pingwinek (*)>

GigabitEthernet0/0: wysłanie DHCP DISCOVER

po zakończeniu sprawdź adres: ip addr

DHCP: wysyłam DHCPDISCOVER (xid=0x562d0ad3)
DHCP: oferta 192.168.1.101 od 192.168.1.10, wysyłam DHCPREQUEST
DHCP: przydzielono 192.168.1.101/24, brama 192.168.1.1, DNS 192.168.1.10, dzierżawa 86400 s
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ dhclient GigabitEthernet0/0
styl systemu Pingwinek (*)>

błąd: to polecenie zmienia ustawienia systemu, a zwykły użytkownik może je tylko oglądać
sugestia: sudo dhclient GigabitEthernet0/0

pomoc: help dhclient
```

```text
uczen@pc2:~$ sudo dhclient -6 GigabitEthernet0/0
styl systemu Pingwinek (*)>

błąd: DHCPv6 nie jest obsługiwany – IPv6 komputer dostaje z SLAAC (ogłoszeń routera)
sugestia: adresy: ip -6 addr

pomoc: help dhclient
```

### resolvectl

**Pomoc**

```text
uczen@pc2:~$ help resolvectl
styl systemu Pingwinek (*)>

Pokazuje i zmienia, który serwer DNS odpowiada na pytania tego komputera, i czyści zapamiętane odpowiedzi. Zmiana serwera – przez sudo.

  resolvectl status            - który serwer DNS jest ustawiony.
  resolvectl dns <if> <adres>  - wskazanie innego serwera DNS.
  resolvectl flush-caches      - zapomnienie zapamiętanych odpowiedzi DNS.
```

**Przykłady wyników**

```text
uczen@pc2:~$ resolvectl status
styl systemu Pingwinek (*)>

Link --------------------------: GigabitEthernet0/0
DNS Servers -------------------: 192.168.1.10

uczen@pc2:~$ sudo resolvectl dns GigabitEthernet0/0 192.168.1.10
styl systemu Pingwinek (*)>

Serwer DNS: 192.168.1.10

uczen@pc2:~$ resolvectl flush-caches
styl systemu Pingwinek (*)>

Pamięć podręczna DNS ----------: 0 wpisów usunięto
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ resolvectl dns GigabitEthernet0/0 192.168.1.10
styl systemu Pingwinek (*)>

błąd: to polecenie zmienia ustawienia systemu, a zwykły użytkownik może je tylko oglądać
sugestia: sudo resolvectl dns GigabitEthernet0/0 192.168.1.10

pomoc: help resolvectl
```

```text
uczen@pc2:~$ resolvectl statsu
styl systemu Pingwinek (*)>

błąd: po „resolvectl” symulator nie rozumie słowa „statsu”
sugestia: czy masz na myśli „status”

pomoc: help resolvectl
```

### nslookup

**Pomoc**

```text
uczen@pc2:~$ help nslookup
styl systemu Pingwinek (*)>

Pyta ustawiony serwer DNS o adres nazwy. Wpisów z /etc/hosts nie bierze pod uwagę.

  nslookup <nazwa>             - jaki adres IPv4 ma nazwa.
  nslookup -type=AAAA <nazwa>  - jaki adres IPv6 ma nazwa.
```

**Przykłady wyników**

```text
uczen@pc2:~$ nslookup www.szkola.lab
styl systemu Pingwinek (*)>

Serwer: 192.168.1.10
www.szkola.lab  A  192.168.1.10
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ nslookup -type=TXT szkola.lab
styl systemu Pingwinek (*)>

błąd: serwer DNS w symulatorze przechowuje tylko wpisy A, AAAA i MX – „TXT” do nich nie należy
sugestia: typy: A, AAAA, MX

pomoc: help nslookup
```

### dig

**Pomoc**

```text
uczen@pc2:~$ help dig
styl systemu Pingwinek (*)>

Pyta ustawiony serwer DNS o jeden rodzaj wpisu: adres IPv4, adres IPv6 albo serwer poczty.

  dig <nazwa> [A | AAAA | MX]  - odpowiedź serwera DNS o wybrany rodzaj wpisu (bez typu – A).
```

**Przykłady wyników**

```text
uczen@pc2:~$ dig www.szkola.lab
styl systemu Pingwinek (*)>

Serwer: 192.168.1.10
DNS: www.szkola.lab (A) → 192.168.1.10 – z pamięci podręcznej, bez zapytania
www.szkola.lab  A  192.168.1.10

uczen@pc2:~$ dig szkola.lab MX
styl systemu Pingwinek (*)>

Serwer: 192.168.1.10
szkola.lab  MX  mail.szkola.lab
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ dig @8.8.8.8 www.szkola.lab
styl systemu Pingwinek (*)>

błąd: symulator pyta zawsze serwer DNS ustawiony na karcie – innego serwera nie można podać w poleceniu
sugestia: zmiana serwera DNS: sudo resolvectl dns GigabitEthernet0/0 <adres>

pomoc: help dig
```

### host

**Pomoc**

```text
uczen@pc2:~$ help host
styl systemu Pingwinek (*)>

Najkrótszy sposób, żeby dowiedzieć się, jaki adres ma nazwa.

  host <nazwa>  - adres przypisany do nazwy.
```

**Przykłady wyników**

```text
uczen@pc2:~$ host www.szkola.lab
styl systemu Pingwinek (*)>

Serwer: 192.168.1.10
DNS: www.szkola.lab (A) → 192.168.1.10 – z pamięci podręcznej, bez zapytania
www.szkola.lab  A  192.168.1.10
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ host
styl systemu Pingwinek (*)>

błąd: podaj nazwę do sprawdzenia
sugestia: dig <nazwa>

pomoc: help host
```

### hostname

**Pomoc**

```text
uczen@pc2:~$ help hostname
styl systemu Pingwinek (*)>

Wypisuje nazwę, pod jaką komputer występuje w sieci.

  hostname  - nazwa tego komputera.
```

**Przykłady wyników**

```text
uczen@pc2:~$ hostname
styl systemu Pingwinek (*)>

pc2
```

### sudo

**Pomoc**

```text
uczen@pc2:~$ help sudo
styl systemu Pingwinek (*)>

Zwykły użytkownik może ustawienia tylko oglądać. Słowo sudo przed poleceniem daje mu na ten jeden raz prawa administratora, więc może je zmienić.

  sudo <polecenie>  - jednorazowe prawa administratora dla polecenia.
```

**Przykłady wyników**

```text
uczen@pc2:~$ sudo ip link set GigabitEthernet0/0 up
styl systemu Pingwinek (*)>

GigabitEthernet0/0: włączony (stan łącza: aktywny)
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ sudo
styl systemu Pingwinek (*)>

błąd: podaj polecenie do wykonania jako administrator
sugestia: sudo <polecenie>

pomoc: help sudo
```

### curl

**Pomoc**

```text
uczen@pc2:~$ help curl
styl systemu Pingwinek (*)>

Otwiera stronę WWW albo pobiera plik z serwera FTP i pokazuje, co przyszło. Gdy adres FTP kończy się „/”, dostaniesz spis plików.

  curl http://<host>/<ścieżka>              - strona WWW przesłana otwartym tekstem (HTTP).
  curl https://<host>/<ścieżka>             - strona WWW w szyfrowanym połączeniu (HTTPS).
  curl ftp://<login>:<hasło>@<host>/<plik>  - plik z FTP – login i hasło wpisane w adresie.
  curl -u <login>:<hasło> ftp://<host>/     - spis plików na serwerze FTP – login i hasło po -u.
```

**Przykłady wyników**

```text
uczen@pc2:~$ curl http://www.szkola.lab/
styl systemu Pingwinek (*)>

HTTP: otwieram http://www.szkola.lab/
DNS: www.szkola.lab (A) → 192.168.1.10 – z pamięci podręcznej, bez zapytania
HTTP: 200 OK, 193 B
  Witaj na serwerze szkolnym!
  Stronę wysłał serwer WWW – porównaj, jak wygląda w pakietach HTTP, a jak w HTTPS.

uczen@pc2:~$ curl -u uczen:haslo123 ftp://ftp.szkola.lab/
styl systemu Pingwinek (*)>

FTP: łączę się z ftp.szkola.lab jako uczen
  < 220 Serwer FTP gotowy
  < 331 Podaj hasło dla uczen
  < 230 Zalogowano
  < 229 Tryb pasywny (|||50947|)
  < 150 Otwieram połączenie danych
  < 226 Transfer zakończony
      49  zadanie.txt
  < 221 Do widzenia
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ curl gopher://www.szkola.lab/
styl systemu Pingwinek (*)>

błąd: symulator pobiera tylko strony WWW i pliki FTP – „gopher” to inny sposób przesyłania
sugestia: obsługiwane: http://, https://, ftp://

pomoc: help curl
```

### wget

**Pomoc**

```text
uczen@pc2:~$ help wget
styl systemu Pingwinek (*)>

Ściąga plik ze strony WWW albo z serwera FTP.

  wget <adres URL>                              - plik spod podanego adresu.
  wget --user=<login> --password=<hasło> ftp://<host>/<plik>
                                                - plik z FTP – login i hasło w opcjach.
```

**Przykłady wyników**

```text
uczen@pc2:~$ wget http://www.szkola.lab/
styl systemu Pingwinek (*)>

HTTP: otwieram http://www.szkola.lab/
DNS: www.szkola.lab (A) → 192.168.1.10 – z pamięci podręcznej, bez zapytania
HTTP: 200 OK, 193 B
  Witaj na serwerze szkolnym!
  Stronę wysłał serwer WWW – porównaj, jak wygląda w pakietach HTTP, a jak w HTTPS.
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ wget
styl systemu Pingwinek (*)>

błąd: podaj adres URL
sugestia: wget http://www.szkola.lab/

pomoc: help wget
```

### ntpdate

**Pomoc**

```text
uczen@pc2:~$ help ntpdate
styl systemu Pingwinek (*)>

Pyta serwer czasu (NTP), która jest godzina, i od razu poprawia zegar komputera. Tylko przez sudo.

  ntpdate <serwer>  - zegar poprawiony według serwera czasu.
```

**Przykłady wyników**

```text
uczen@pc2:~$ sudo ntpdate ntp.szkola.lab
styl systemu Pingwinek (*)>

NTP: pytam ntp.szkola.lab o czas (zegar lokalny 07:58:41.250)
NTP: przesunięcie 79.020 s, opóźnienie 4 ms, stratum 1
NTP: zegar ustawiony na 2026-10-19 08:00:00.274
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ ntpdate ntp.szkola.lab
styl systemu Pingwinek (*)>

błąd: zegar systemu może przestawić tylko administrator
sugestia: sudo ntpdate ntp.szkola.lab

pomoc: help ntpdate
```

```text
uczen@pc2:~$ sudo ntpdate
styl systemu Pingwinek (*)>

błąd: podaj serwer czasu
sugestia: sudo ntpdate ntp.szkola.lab

pomoc: help ntpdate
```

### timedatectl

**Pomoc**

```text
uczen@pc2:~$ help timedatectl
styl systemu Pingwinek (*)>

Pokazuje, co wskazuje zegar komputera i o ile różni się od wzorca.

  timedatectl [status]  - zegar komputera i jego odchyłka.
  date                  - dzień i godzina na zegarze.
```

**Przykłady wyników**

```text
uczen@pc2:~$ timedatectl
styl systemu Pingwinek (*)>

Czas urządzenia ------------------------------: 2026-10-19 08:00:00.000 (przy kroku 0)
Przesunięcie względem czasu wzorcowego -------: 0.000 s
```

### nc

**Pomoc**

```text
uczen@pc2:~$ help nc
styl systemu Pingwinek (*)>

Wysyła dane do wskazanego portu innego komputera – przez TCP (z potwierdzeniami) albo UDP (-u, bez potwierdzeń). Ilość danych ustalasz przez head -c.

  nc <host> <port>                              - dane przez TCP – odbiorca potwierdza, co dostał.
  nc -u <host> <port>                           - dane przez UDP – bez potwierdzeń.
  head -c <bajty> /dev/zero | nc [-u] <host> <port>
                                                - tyle bajtów danych testowych, ile podasz.
  echo "<tekst>" | nc <host> <port>             - wpisany tekst jako dane.
```

**Przykłady wyników**

```text
uczen@pc2:~$ head -c 4000 /dev/zero | nc 192.168.1.10 9
styl systemu Pingwinek (*)>

TCP: wysyłam 4000 B do 192.168.1.10, port 9 (segmenty po 1000 B)
TCP: połączenie nawiązane (okno odbiorcy 4000 B)
TCP: wszystkie 4000 B potwierdzone – wysłane segmenty: 6, w tym retransmisje: 0
TCP: połączenie zamknięte

uczen@pc2:~$ nc -u 192.168.1.10 9
styl systemu Pingwinek (*)>

symulator wysyła 4000 B danych testowych; ilość ustalisz: head -c <bajty> /dev/zero | nc -u 192.168.1.10 9

UDP: wysyłam 4000 B do 192.168.1.10, port 9 – 4 datagram(ów) po 1000 B
UDP: wysłano 4 datagram(ów). UDP nie potwierdza odbioru – nadawca nie wie, ile z nich dotarło.
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ nc -l 9
styl systemu Pingwinek (*)>

błąd: nasłuchiwanie (-l) nie jest obsługiwane – odbiorcą danych testowych jest usługa discard serwera (port 9)
sugestia: nc <serwer> 9

pomoc: help nc
```

```text
uczen@pc2:~$ nc 192.168.1.10
styl systemu Pingwinek (*)>

błąd: podaj odbiorcę i port
sugestia: head -c 4000 /dev/zero | nc <host> <port>

pomoc: help nc
```

### nmcli

**Pomoc**

```text
uczen@pc2:~$ help nmcli
styl systemu Pingwinek (*)>

Zapisuje login i hasło, którymi karta loguje się na porcie przełącznika (802.1X), i włącza albo wyłącza połączenie – włączenie rozpoczyna logowanie.

  nmcli connection modify <if> 802-1x.eap md5 802-1x.identity <login> 802-1x.password <hasło>
                                                - login i hasło do logowania na porcie (EAP-MD5).
  nmcli connection up <if>                      - włączenie połączenia i logowanie na porcie.
  nmcli connection down <if>                    - wyłączenie połączenia i wylogowanie.
  nmcli device status                           - podgląd kart i ich połączeń.
```

**Przykłady wyników**

```text
uczen@pc2:~$ nmcli device status
styl systemu Pingwinek (*)>

URZĄDZENIE          TYP       STAN       POŁĄCZENIE
GigabitEthernet0/0  ethernet  połączono  GigabitEthernet0/0

uczen@pc2:~$ nmcli connection modify GigabitEthernet0/0 802-1x.eap md5 802-1x.identity uczen 802-1x.password haslo123
styl systemu Pingwinek (*)>

GigabitEthernet0/0: login i hasło 802.1X zapisane

zaczną działać po: nmcli connection up GigabitEthernet0/0
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ nmcli connection restart GigabitEthernet0/0
styl systemu Pingwinek (*)>

błąd: po „nmcli connection” symulator nie rozumie słowa „restart”
sugestia: nmcli connection show | modify | up | down <if>

pomoc: help nmcli
```

### sysctl

**Pomoc**

```text
uczen@pc2:~$ help sysctl
styl systemu Pingwinek (*)>

Odczytuje i zmienia przełącznik, od którego zależy, czy karta sama buduje adres IPv6 z ogłoszeń routera (SLAAC). Zmiana – przez sudo.

  sysctl net.ipv6.conf.<if>.autoconf           - czy SLAAC na karcie jest włączony.
  sysctl -w net.ipv6.conf.<if>.autoconf=1 | 0  - włączenie (1) albo wyłączenie (0) SLAAC.
```

**Przykłady wyników**

```text
uczen@pc2:~$ sysctl net.ipv6.conf.GigabitEthernet0/0.autoconf
styl systemu Pingwinek (*)>

net.ipv6.conf.GigabitEthernet0/0.autoconf = 0

uczen@pc2:~$ sudo sysctl -w net.ipv6.conf.GigabitEthernet0/0.autoconf=1
styl systemu Pingwinek (*)>

net.ipv6.conf.GigabitEthernet0/0.autoconf = 1

IPv6: adres link-local fe80::eb:14ff:fe0a:74a0 (fe80::/64 + EUI-64), wysyłam Router Solicitation
IPv6: brak ogłoszenia routera
Czy router ma na tym interfejsie adres IPv6 z prefiksem /64 i jest włączony?
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ sysctl -w net.ipv6.conf.GigabitEthernet0/0.autoconf=0
styl systemu Pingwinek (*)>

błąd: to polecenie zmienia ustawienia systemu, a zwykły użytkownik może je tylko oglądać
sugestia: sudo sysctl -w net.ipv6.conf.GigabitEthernet0/0.autoconf=0

pomoc: help sysctl
```

```text
uczen@pc2:~$ sysctl net.ipv6.conf.GigabitEthernet0/0.forwarding
styl systemu Pingwinek (*)>

net.ipv6.conf.GigabitEthernet0/0.forwarding = 0
```

### lp

**Pomoc**

```text
uczen@pc2:~$ help lp
styl systemu Pingwinek (*)>

Wysyła dokument do drukarki sieciowej (protokół IPP, port TCP 631).

  lp -h <adres drukarki> <plik>  - dokument wysłany do drukarki o podanym adresie.
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ lp referat.pdf
styl systemu Pingwinek (*)>

błąd: podaj drukarkę: -h <adres drukarki>
sugestia: lp -h 192.168.1.50 referat.pdf

pomoc: help lp
```

### tc

**Pomoc**

```text
uczen@pc2:~$ help tc
styl systemu Pingwinek (*)>

Celowo psuje łącze karty: część ramek ginie po drodze. Pozwala zobaczyć, jak TCP i UDP radzą sobie ze stratami. Zmiana – przez sudo.

  tc qdisc add dev <if> root netem loss <n>%  - ginie średnio <n>% ramek.
  tc qdisc del dev <if> root                  - łącze znów bez strat.
  tc qdisc show                               - czy i ile ramek ginie.
```

**Przykłady wyników**

```text
uczen@pc2:~$ sudo tc qdisc add dev GigabitEthernet0/0 root netem loss 20%
styl systemu Pingwinek (*)>

Kabel na GigabitEthernet0/0: ginie średnio 20% ramek (w obie strony).

uczen@pc2:~$ tc qdisc show
styl systemu Pingwinek (*)>

qdisc netem dev GigabitEthernet0/0 root loss 20%

uczen@pc2:~$ sudo tc qdisc del dev GigabitEthernet0/0 root
styl systemu Pingwinek (*)>

Kabel na GigabitEthernet0/0: bez strat.
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ tc qdisc add dev GigabitEthernet0/0 root netem loss 20%
styl systemu Pingwinek (*)>

błąd: to polecenie zmienia ustawienia systemu, a zwykły użytkownik może je tylko oglądać
sugestia: sudo tc qdisc add dev GigabitEthernet0/0 root netem loss 20%

pomoc: help tc
```

```text
uczen@pc2:~$ sudo tc qdisc ad dev GigabitEthernet0/0 root netem loss 20%
styl systemu Pingwinek (*)>

błąd: po „tc qdisc” symulator nie rozumie słowa „ad”
sugestia: czy masz na myśli „add”

pomoc: help tc
```

### hostnamectl

**Pomoc**

```text
uczen@pc2:~$ help hostnamectl
styl systemu Pingwinek (*)>

Pokazuje i zmienia nazwę komputera. Zmiana – przez sudo.

  hostnamectl                       - obecna nazwa komputera.
  hostnamectl set-hostname <nazwa>  - nowa nazwa komputera.
```

**Przykłady wyników**

```text
uczen@pc2:~$ hostnamectl
styl systemu Pingwinek (*)>

Nazwa komputera ---------------: pc2

uczen@pc2:~$ sudo hostnamectl set-hostname pc2
styl systemu Pingwinek (*)>

Nazwa komputera ---------------: pc2
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ hostnamectl set-hostname pc-biuro
styl systemu Pingwinek (*)>

błąd: to polecenie zmienia ustawienia systemu, a zwykły użytkownik może je tylko oglądać
sugestia: sudo hostnamectl set-hostname pc-biuro

pomoc: help hostnamectl
```

### cat

**Pomoc**

```text
uczen@pc2:~$ help cat
styl systemu Pingwinek (*)>

Wypisuje treść pliku tekstowego, np. /etc/resolv.conf albo /etc/hosts; na serwerze także plików usług (strefa DNS, dhcpd.conf, strony, pliki FTP). Ścieżka może być względna, np. cat hosts w katalogu /etc.

  cat <plik>  - treść pliku na ekranie.
```

**Przykłady wyników**

```text
uczen@pc2:~$ cat /etc/resolv.conf
styl systemu Pingwinek (*)>

# serwer DNS systemu (w symulatorze – jeden)
nameserver 192.168.1.10

uczen@pc2:~$ cat /etc/hosts
styl systemu Pingwinek (*)>

# /etc/hosts – nazwy przypisane na stałe na tym komputerze
127.0.0.1       localhost

uczen@pc2:~$ cat /etc/fstab
styl systemu Pingwinek (*)>

/etc/fstab – atrapa: plik jest w układzie katalogów, ale symulator go nie używa

uczen@srv1:~$ cat /etc/bind/db.szkola.lab
styl systemu Pingwinek (*)>

; strefa szkola.lab – rekordy serwera DNS (w symulatorze: A, AAAA, MX)
$ORIGIN szkola.lab.
www           IN  A     192.168.1.10
ftp           IN  A     192.168.1.10
mail          IN  A     192.168.1.10
ntp           IN  A     192.168.1.10
@             IN  MX    10 mail.szkola.lab.
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ cat /etc/shadow
styl systemu Pingwinek (*)>

błąd: w katalogu /etc nie ma pliku „shadow”
sugestia: pliki w katalogu: ls /etc

pomoc: help cat
```

```text
uczen@pc2:~$ cat /etc
styl systemu Pingwinek (*)>

błąd: „/etc” to katalog, a nie plik
sugestia: zawartość: ls /etc

pomoc: help cat
```

### echo

**Pomoc**

```text
uczen@pc2:~$ help echo
styl systemu Pingwinek (*)>

Wpisuje tekst do pliku konfiguracyjnego. Pliki systemu należą do administratora, dlatego tekst przekazujesz przez potok do sudo tee (-a – na koniec pliku).

  echo "<tekst>" | sudo tee <plik>        - plik z nową treścią (stara znika).
  echo "<tekst>" | sudo tee -a <plik>     - nowy wiersz na końcu pliku.
  echo "<login>:<hasło>" | sudo chpasswd  - nowe hasło dla konta.
```

**Przykłady wyników**

```text
uczen@pc2:~$ echo "192.168.1.10 intranet.szkola.lab" | sudo tee -a /etc/hosts
styl systemu Pingwinek (*)>

192.168.1.10 intranet.szkola.lab
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ echo "192.168.1.10 intranet.szkola.lab" >> /etc/hosts
styl systemu Pingwinek (*)>

błąd: /etc/hosts może zmienić tylko administrator – przekierowanie > działa z prawami zwykłego użytkownika
sugestia: echo "192.168.1.10 intranet.szkola.lab" | sudo tee -a /etc/hosts

pomoc: help echo
```

```text
uczen@pc2:~$ echo "nameserver 192.168.1.10" | tee /etc/resolv.conf
styl systemu Pingwinek (*)>

błąd: /etc/resolv.conf może zmienić tylko administrator – sudo musi stać przed tee, bo to tee zapisuje plik
sugestia: … | sudo tee /etc/resolv.conf

pomoc: help echo
```

### sed

**Pomoc**

```text
uczen@pc2:~$ help sed
styl systemu Pingwinek (*)>

Poprawia plik bez otwierania edytora: kasuje wiersze z danym tekstem (d) albo podmienia tekst (s). Zapis do pliku (-i) – przez sudo.

  sed -i '/<tekst>/d' <plik>         - skasowanie wierszy, w których jest tekst.
  sed -i 's/<stary>/<nowy>/' <plik>  - podmiana tekstu w pliku.
```

**Przykłady wyników**

```text
uczen@pc2:~$ sudo sed -i '/intranet/d' /etc/hosts
styl systemu Pingwinek (*)>

/etc/hosts: usunięto 1 wiersz

sprawdź: cat /etc/hosts
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ sed -i '/intranet/d' /etc/hosts
styl systemu Pingwinek (*)>

błąd: to polecenie zmienia ustawienia systemu, a zwykły użytkownik może je tylko oglądać
sugestia: sudo sed -i '/intranet/d' /etc/hosts

pomoc: help sed
```

### ls

**Pomoc**

```text
uczen@pc2:~$ help ls
styl systemu Pingwinek (*)>

Pokazuje, co leży w katalogu. Katalogi usług mają prawdziwą treść (strony w /var/www/html, pliki FTP w /srv/ftp, strefy DNS w /etc/bind). Pozostałe, np. /usr albo /tmp, to atrapy – są w układzie, ale symulator nic w nich nie przechowuje.

  ls [<katalog>]     - pliki i katalogi (bez nazwy – w bieżącym); katalogi kończą się ukośnikiem /.
  ls -a [<katalog>]  - to samo oraz ./ (ten katalog) i ../ (katalog wyżej).
```

**Przykłady wyników**

```text
uczen@pc2:~$ ls /
styl systemu Pingwinek (*)>

bin/  boot/  dev/  etc/  home/  lib/  media/  mnt/  opt/  proc/  root/  run/  sbin/  srv/  sys/  tmp/  usr/  var/

uczen@pc2:~$ ls /usr
styl systemu Pingwinek (*)>

bin/  lib/  local/  sbin/  share/

atrapa: programy i biblioteki użytkowników – symulator nic tu nie przechowuje

uczen@srv1:~$ ls /etc
styl systemu Pingwinek (*)>

bind/  dhcp/  fstab  group  hostname  hosts  mailname  passwd  resolv.conf  ssh/  ssl/

uczen@srv1:~$ ls /var/www/html
styl systemu Pingwinek (*)>

index.html  plan
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ ls /etc/xyz
styl systemu Pingwinek (*)>

błąd: nie ma katalogu „/etc/xyz”
sugestia: katalogi obok: ls /etc

pomoc: help ls
```

```text
uczen@srv1:~$ ls /etc/ssl/private
styl systemu Pingwinek (*)>

błąd: /etc/ssl/private – do tego katalogu zagląda tylko administrator
sugestia: sudo ls /etc/ssl/private

pomoc: help ls
```

### cd

**Pomoc**

```text
uczen@pc2:~$ help cd
styl systemu Pingwinek (*)>

Zmienia bieżący katalog terminala – widać go w znaku zachęty (~ to katalog domowy). Polecenia z plikami, np. cat i ls, szukają wtedy ścieżek względnych w tym katalogu.

  cd <katalog>  - przejście do katalogu (ścieżka od / albo względna).
  cd ..         - przejście o katalog wyżej.
  cd [~]        - powrót do katalogu domowego.
```

**Przykłady wyników**

```text
uczen@pc2:~$ cd /etc
styl systemu Pingwinek (*)>


uczen@pc2:/etc$ cat hostname
styl systemu Pingwinek (*)>

pc2

uczen@pc2:/etc$ cd ..
styl systemu Pingwinek (*)>


uczen@pc2:/$ cd /tmp
styl systemu Pingwinek (*)>

atrapa: pliki tymczasowe – symulator nic tu nie przechowuje

uczen@pc2:/tmp$ cd
styl systemu Pingwinek (*)>

```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ cd /etc/hosts
styl systemu Pingwinek (*)>

błąd: „/etc/hosts” to plik, a nie katalog
sugestia: treść pliku: cat /etc/hosts

pomoc: help cd
```

```text
uczen@pc2:~$ cd /root
styl systemu Pingwinek (*)>

błąd: /root – do tego katalogu wchodzi tylko administrator
sugestia: zawartość: sudo ls /root

pomoc: help cd
```

### nano

**Pomoc**

```text
uczen@pc2:~$ help nano
styl systemu Pingwinek (*)>

Otwiera plik w edytorze w oknie urządzenia, np. stronę /var/www/html/index.html albo /etc/hosts. Zapis sprawdza składnię tak samo jak sudo tee i od razu zmienia działanie usługi. Pliki systemu zapisuje się tylko przez sudo.

  nano <plik>       - plik otwarty w edytorze tylko do odczytu.
  sudo nano <plik>  - plik otwarty w edytorze z możliwością zapisu.
```

**Przykłady wyników**

```text
uczen@srv1:~$ sudo nano /var/www/html/index.html
styl systemu Pingwinek (*)>

edytor: /var/www/html/index.html

uczen@pc2:~$ nano /etc/hosts
styl systemu Pingwinek (*)>

edytor: /etc/hosts (tylko do odczytu)
```

**Błędy i podpowiedzi**

```text
uczen@pc2:~$ nano
styl systemu Pingwinek (*)>

błąd: podaj plik do otwarcia
sugestia: sudo nano /etc/hosts

pomoc: help nano
```

```text
uczen@pc2:~$ nano /etc
styl systemu Pingwinek (*)>

błąd: „/etc” to katalog, a nie plik
sugestia: zawartość: ls /etc

pomoc: help nano
```

### pwd

**Pomoc**

```text
uczen@pc2:~$ help pwd
styl systemu Pingwinek (*)>

Wypisuje pełną ścieżkę katalogu, w którym jest teraz terminal.

  pwd  - pełna ścieżka bieżącego katalogu.
```

**Przykłady wyników**

```text
uczen@pc2:~$ cd /var
styl systemu Pingwinek (*)>


uczen@pc2:/var$ pwd
styl systemu Pingwinek (*)>

/var

uczen@pc2:/var$ cd
styl systemu Pingwinek (*)>

```

### rm

**Pomoc**

```text
uczen@pc2:~$ help rm
styl systemu Pingwinek (*)>

Kasuje plik. Swoje pliki z katalogu domowego (np. pobrane przez wget) usuwasz sam, a strony WWW i pliki FTP na serwerze – tylko przez sudo.

  rm <plik>  - skasowanie pliku: własnego z katalogu domowego bez sudo, strony WWW albo pliku FTP – przez sudo.
```

**Przykłady wyników**

```text
uczen@srv1:~$ echo "Plan lekcji: poniedziałek 8:00" | sudo tee /var/www/html/plan
styl systemu Pingwinek (*)>

Plan lekcji: poniedziałek 8:00

uczen@srv1:~$ sudo rm /var/www/html/plan
styl systemu Pingwinek (*)>

usunięto: /var/www/html/plan
```

**Błędy i podpowiedzi**

```text
uczen@srv1:~$ rm /var/www/html/index.html
styl systemu Pingwinek (*)>

błąd: to polecenie zmienia ustawienia systemu, a zwykły użytkownik może je tylko oglądać
sugestia: sudo rm /var/www/html/index.html

pomoc: help rm
```

```text
uczen@pc2:~$ rm
styl systemu Pingwinek (*)>

błąd: podaj plik do usunięcia
sugestia: rm <plik>

pomoc: help rm
```

## Serwer – usługi i pliki konfiguracyjne

### systemctl

**Pomoc**

```text
uczen@srv1:~$ help systemctl
styl systemu Pingwinek (*)>

Włącza, wyłącza i sprawdza programy-usługi serwera: apache2 (WWW), bind9 (DNS), isc-dhcp-server (DHCP), vsftpd (FTP), postfix (poczta), chrony (NTP), inetd (discard). Zmiana – przez sudo.

  systemctl status [<usługa>]                   - czy usługi działają (albo jedna usługa).
  systemctl start | stop | restart <usługa>     - uruchomienie, zatrzymanie albo ponowne uruchomienie usługi.
  systemctl enable --now | disable --now <usługa>
                                                - usługa włączona albo wyłączona także po restarcie serwera.
  systemctl list-units --type=service           - spis usług serwera.
```

**Przykłady wyników**

```text
uczen@srv1:~$ systemctl status
styl systemu Pingwinek (*)>

USŁUGA                   STAN         OPIS
apache2.service          uruchomiona  serwer WWW (HTTP 80, HTTPS 443)
bind9.service            uruchomiona  serwer DNS (53)
isc-dhcp-server.service  uruchomiona  serwer DHCP (UDP 67)
vsftpd.service           uruchomiona  serwer FTP (TCP 21)
postfix.service          uruchomiona  serwer poczty (SMTP 25, POP3 110)
chrony.service           uruchomiona  serwer czasu NTP (UDP 123)
inetd.service            uruchomiona  usługa discard (port 9) – odbiera dane testowe

uczen@srv1:~$ sudo systemctl stop vsftpd
styl systemu Pingwinek (*)>

vsftpd: zatrzymana

uczen@srv1:~$ sudo systemctl start vsftpd
styl systemu Pingwinek (*)>

vsftpd: uruchomiona
```

**Błędy i podpowiedzi**

```text
uczen@srv1:~$ systemctl stop vsftpd
styl systemu Pingwinek (*)>

błąd: to polecenie zmienia ustawienia systemu, a zwykły użytkownik może je tylko oglądać
sugestia: sudo systemctl stop vsftpd

pomoc: help systemctl
```

```text
uczen@srv1:~$ sudo systemctl stp vsftpd
styl systemu Pingwinek (*)>

błąd: nieznana akcja „stp”
sugestia: czy masz na myśli „stop”

pomoc: help systemctl
```

```text
uczen@srv1:~$ sudo systemctl start nginx
styl systemu Pingwinek (*)>

błąd: ten serwer nie ma usługi „nginx”
sugestia: usługi: apache2, bind9, isc-dhcp-server, vsftpd, postfix, chrony, inetd

pomoc: help systemctl
```

### service

**Pomoc**

```text
uczen@srv1:~$ help service
styl systemu Pingwinek (*)>

Inny zapis tego samego co systemctl – spotykany w starszych instrukcjach.

  service <usługa> start | stop | restart | status
                                                - sterowanie jedną usługą.
  service --status-all                          - czy działają wszystkie usługi.
```

**Przykłady wyników**

```text
uczen@srv1:~$ service --status-all
styl systemu Pingwinek (*)>

USŁUGA                   STAN         OPIS
apache2.service          uruchomiona  serwer WWW (HTTP 80, HTTPS 443)
bind9.service            uruchomiona  serwer DNS (53)
isc-dhcp-server.service  uruchomiona  serwer DHCP (UDP 67)
vsftpd.service           uruchomiona  serwer FTP (TCP 21)
postfix.service          uruchomiona  serwer poczty (SMTP 25, POP3 110)
chrony.service           uruchomiona  serwer czasu NTP (UDP 123)
inetd.service            uruchomiona  usługa discard (port 9) – odbiera dane testowe

uczen@srv1:~$ sudo service bind9 restart
styl systemu Pingwinek (*)>

bind9: uruchomiona
```

### a2enmod

**Pomoc**

```text
uczen@srv1:~$ help a2enmod
styl systemu Pingwinek (*)>

Włącza (a2enmod) albo wyłącza (a2dismod) obsługę HTTPS w serwerze WWW apache2. Tylko przez sudo.

  a2enmod ssl   - strony dostępne także przez HTTPS.
  a2dismod ssl  - strony tylko przez HTTP.
```

**Przykłady wyników**

```text
uczen@srv1:~$ sudo a2dismod ssl
styl systemu Pingwinek (*)>

moduł ssl wyłączony – HTTPS nie działa

w prawdziwym systemie potem: sudo systemctl restart apache2 (w symulatorze zmiana działa od razu)

uczen@srv1:~$ sudo a2enmod ssl
styl systemu Pingwinek (*)>

moduł ssl włączony – HTTPS działa

w prawdziwym systemie potem: sudo systemctl restart apache2 (w symulatorze zmiana działa od razu)
```

**Błędy i podpowiedzi**

```text
uczen@srv1:~$ sudo a2enmod rewrite
styl systemu Pingwinek (*)>

błąd: moduł „rewrite” – symulator obsługuje tylko moduł ssl (HTTPS)
sugestia: sudo a2enmod ssl

pomoc: help a2enmod
```

### a2dismod

**Pomoc**

```text
uczen@srv1:~$ help a2dismod
styl systemu Pingwinek (*)>

Wyłącza obsługę HTTPS w serwerze WWW apache2. Tylko przez sudo.

  a2dismod ssl  - strony tylko przez HTTP.
```

### useradd

**Pomoc**

```text
uczen@srv1:~$ help useradd
styl systemu Pingwinek (*)>

Tworzy na serwerze nowego użytkownika – może się potem logować do FTP i ma skrzynkę poczty. Hasło nadaje się osobno (chpasswd). Tylko przez sudo.

  useradd -m <login>  - nowy użytkownik z własnym katalogiem.
```

**Przykłady wyników**

```text
uczen@srv1:~$ sudo useradd -m dyrektor
styl systemu Pingwinek (*)>

konto dyrektor założone (katalog /home/dyrektor)

konto bez hasła – nie zaloguje się, dopóki nie ustawisz: echo "dyrektor:<hasło>" | sudo chpasswd

uczen@srv1:~$ echo "dyrektor:Tajne2026" | sudo chpasswd
styl systemu Pingwinek (*)>

dyrektor: hasło zmienione
```

**Błędy i podpowiedzi**

```text
uczen@srv1:~$ sudo useradd -m nauczyciel
styl systemu Pingwinek (*)>

błąd: konto „nauczyciel” jest już założone
sugestia: nowe hasło: echo "nauczyciel:<hasło>" | sudo chpasswd

pomoc: help useradd
```

```text
uczen@srv1:~$ sudo useradd
styl systemu Pingwinek (*)>

błąd: podaj login
sugestia: sudo useradd -m <login>

pomoc: help useradd
```

### userdel

**Pomoc**

```text
uczen@srv1:~$ help userdel
styl systemu Pingwinek (*)>

Kasuje użytkownika z serwera – traci dostęp do FTP i poczty. Tylko przez sudo.

  userdel [-r] <login>  - skasowanie użytkownika (-r – także jego plików).
```

**Przykłady wyników**

```text
uczen@srv1:~$ sudo userdel -r dyrektor
styl systemu Pingwinek (*)>

konto dyrektor usunięte razem z katalogiem /home/dyrektor
```

**Błędy i podpowiedzi**

```text
uczen@srv1:~$ sudo userdel kowalski
styl systemu Pingwinek (*)>

błąd: na serwerze nie ma konta „kowalski”
sugestia: konta: cat /etc/passwd

pomoc: help userdel
```

### openssl

**Pomoc**

```text
uczen@srv1:~$ help openssl
styl systemu Pingwinek (*)>

Tworzy certyfikat, którym serwer WWW przedstawia się w HTTPS, i pokazuje, na jaką nazwę go wystawiono. Tworzenie – przez sudo.

  openssl req -x509 -newkey rsa:2048 -nodes -subj "/CN=<nazwa>" -keyout /etc/ssl/private/serwer.key -out /etc/ssl/certs/serwer.crt
                                                - nowy certyfikat dla podanej nazwy (CN).
  openssl x509 -in /etc/ssl/certs/serwer.crt -noout -subject
                                                - na jaką nazwę jest certyfikat.
```

**Przykłady wyników**

```text
uczen@srv1:~$ openssl x509 -in /etc/ssl/certs/serwer.crt -noout -subject
styl systemu Pingwinek (*)>

subject=CN = www.szkola.lab

uczen@srv1:~$ sudo openssl req -x509 -newkey rsa:2048 -nodes -subj "/CN=www.szkola.lab" -keyout /etc/ssl/private/serwer.key -out /etc/ssl/certs/serwer.crt
styl systemu Pingwinek (*)>

certyfikat wystawiony dla CN=www.szkola.lab (/etc/ssl/certs/serwer.crt)
```

**Błędy i podpowiedzi**

```text
uczen@srv1:~$ openssl req -x509 -newkey rsa:2048 -nodes -subj "/CN=www.szkola.lab" -keyout /etc/ssl/private/serwer.key -out /etc/ssl/certs/serwer.crt
styl systemu Pingwinek (*)>

błąd: to polecenie zmienia ustawienia systemu, a zwykły użytkownik może je tylko oglądać
sugestia: sudo openssl req -x509 -newkey rsa:2048 -nodes -subj "/CN=www.szkola.lab" -keyout /etc/ssl/private/serwer.key -out /etc/ssl/certs/serwer.crt

pomoc: help openssl
```

## Router i przełącznik – Słupki

Router i przełącznik mają wiersz poleceń w stylu **Słupki** – z poziomami dostępu. Znak zachęty mówi, w którym trybie
jesteś: `R1>` podgląd, `R1#` tryb uprzywilejowany (`enable`), `R1(config)#` konfiguracja (`configure terminal`) i tryby
szczegółowe – interfejs, routing, pula DHCP, VLAN. `exit` cofa o jeden tryb, `end` wraca do `#`. Słowa można skracać do
jednoznacznego początku (`conf t`, `sh ip ro`, `int GigabitEthernet0/0`, `no shut`), `?` albo `help` pokazuje polecenia bieżącego trybu,
a `do <polecenie>` uruchamia podgląd bez wychodzenia z konfiguracji. Polecenie bez wyniku (np. zmiana trybu) nic nie wypisuje.

Uproszczenia: NAT dynamiczny wskazuje sieć wewnętrzną wprost (bez listy dostępu), pula DHCP ma zakres `range` zamiast
wykluczeń, tunel tworzy się jednym poleceniem `tunnel`, a `loss` ustawia gubienie ramek na kablu (polecenie symulatora).
Zmiany działają od razu – `write memory` tylko to potwierdza.

### Router

**`R1>` – polecenia w trybie podstawowym (>)**

| Polecenie | Co robi |
|---|---|
| `enable` | przejście do trybu uprzywilejowanego (#) – pełny podgląd i dostęp do konfiguracji |
| `exit` | koniec sesji – terminal wraca do trybu podstawowego |
| `show access-lists [<lista>]` | listy ACL z regułami, licznikami trafień i interfejsami, na których działają |
| `show ip access-lists [<lista>]` | to samo co show access-lists |
| `show running-config [interface <nazwa>]` | bieżąca konfiguracja zapisana poleceniami Słupków (tylko w trybie #); z interface – tylko jeden port |
| `show interfaces [<nazwa>]` | interfejsy: stan, łącze, adres MAC; z nazwą – szczegóły jednego portu |
| `show interfaces status` | wszystkie interfejsy w jednej tabeli: opis, stan, prędkość, VLAN i co jest po drugiej stronie kabla |
| `show ip interface brief` | adresy IP interfejsów w skrócie |
| `show ip route` | tablica routingu (sieci podłączone, trasy statyczne, RIP, OSPF) |
| `show arp` | tablica ARP: adres IP → adres MAC |
| `show ipv6 neighbors` | sąsiedzi IPv6 (NDP) |
| `show ip dhcp binding` | pule DHCP i adresy wydane klientom |
| `show ip nat translations` | reguły NAT i aktywne tłumaczenia adresów |
| `show ip rip` | sieci ogłaszane przez RIP i trasy od sąsiadów |
| `show ip ospf` | OSPF: identyfikator, sąsiedzi, sieci i koszty |
| `show tunnels` | tunele 6in4 / 4in6 |
| `show nat64` | stan NAT64 i jego tłumaczenia |
| `show clock` | zegar urządzenia |
| `ping <adres \| nazwa> [repeat <n>]` | sprawdza, czy host odpowiada (ICMP echo) |
| `traceroute <adres \| nazwa>` | pokazuje kolejne routery na drodze do hosta |

**`R1#` – polecenia w trybie uprzywilejowanym (#)**

| Polecenie | Co robi |
|---|---|
| `disable` | powrót do trybu podstawowego (>) |
| `configure terminal` | wejście w konfigurację urządzenia; zmiany działają od razu |
| `exit` | koniec sesji – terminal wraca do trybu podstawowego |
| `write memory` | zapis konfiguracji – w symulatorze projekt zapisuje się sam, więc to tylko potwierdzenie |
| `copy running-config startup-config` | to samo co write memory |
| `show access-lists [<lista>]` | listy ACL z regułami, licznikami trafień i interfejsami, na których działają |
| `show ip access-lists [<lista>]` | to samo co show access-lists |
| `show running-config [interface <nazwa>]` | bieżąca konfiguracja zapisana poleceniami Słupków (tylko w trybie #); z interface – tylko jeden port |
| `show interfaces [<nazwa>]` | interfejsy: stan, łącze, adres MAC; z nazwą – szczegóły jednego portu |
| `show interfaces status` | wszystkie interfejsy w jednej tabeli: opis, stan, prędkość, VLAN i co jest po drugiej stronie kabla |
| `show ip interface brief` | adresy IP interfejsów w skrócie |
| `show ip route` | tablica routingu (sieci podłączone, trasy statyczne, RIP, OSPF) |
| `show arp` | tablica ARP: adres IP → adres MAC |
| `show ipv6 neighbors` | sąsiedzi IPv6 (NDP) |
| `show ip dhcp binding` | pule DHCP i adresy wydane klientom |
| `show ip nat translations` | reguły NAT i aktywne tłumaczenia adresów |
| `show ip rip` | sieci ogłaszane przez RIP i trasy od sąsiadów |
| `show ip ospf` | OSPF: identyfikator, sąsiedzi, sieci i koszty |
| `show tunnels` | tunele 6in4 / 4in6 |
| `show nat64` | stan NAT64 i jego tłumaczenia |
| `show clock` | zegar urządzenia |
| `ping <adres \| nazwa> [repeat <n>]` | sprawdza, czy host odpowiada (ICMP echo) |
| `traceroute <adres \| nazwa>` | pokazuje kolejne routery na drodze do hosta |
| `clear arp-cache` | czyści tablicę ARP |
| `clear ipv6 neighbors` | czyści tablicę sąsiadów IPv6 |
| `clear ip nat translation` | usuwa aktywne tłumaczenia NAT (reguły zostają) |
| `clear nat64 translations` | usuwa aktywne tłumaczenia NAT64 |

**`R1(config)#` – polecenia w trybie konfiguracji (config)**

| Polecenie | Co robi |
|---|---|
| `exit` | o jeden tryb w górę (z interfejsu do config, z config do #) |
| `end` | koniec konfiguracji – powrót prosto do trybu uprzywilejowanego (#) |
| `hostname <nazwa>` | zmienia nazwę urządzenia (widać ją w znaku zachęty) |
| `interface <nazwa>` | przejście do konfiguracji interfejsu: pełna nazwa albo skrót (GigabitEthernet0/1, gi0/1, g0/1, tun0) |
| `interface range <interfejs> - <numer> [, <interfejs> …]` | kilka interfejsów naraz, np. g0/1 - 4, g0/6 – kolejne polecenia działają na każdym z nich |
| `ip route <sieć> <maska> <następny skok>` | trasa statyczna IPv4; 0.0.0.0 0.0.0.0 – trasa domyślna |
| `no ip route <sieć> <maska>` | usuwa trasę statyczną |
| `ipv6 route <prefiks>/<długość> <następny skok>` | trasa statyczna IPv6; ::/0 – trasa domyślna |
| `no ipv6 route <prefiks>/<długość>` | usuwa trasę IPv6 |
| `router rip` | konfiguracja RIP (wersja 2): potem network <sieć> |
| `no router rip` | wyłącza RIP i usuwa jego trasy |
| `router ospf <nr procesu>` | konfiguracja OSPF; numer procesu jest tylko lokalny (symulator ma jeden proces) |
| `no router ospf [nr procesu]` | wyłącza OSPF i usuwa jego trasy |
| `ip dhcp pool <nazwa>` | tworzy albo zmienia pulę DHCP; potem network, default-router, range, dns-server |
| `ip dhcp excluded-address <pierwszy adres> [<ostatni adres>]` | adresy, których serwer DHCP nie wyda (brama, serwery, drukarki) |
| `no ip dhcp excluded-address <pierwszy adres> [<ostatni adres>]` | cofa wykluczenie adresów |
| `access-list <numer> permit \| deny <reguła>` | dopisuje regułę do listy numerowanej: 1–99 standardowa (źródło), 100–199 rozszerzona (protokół, źródło, cel, port) |
| `no access-list <numer>` | usuwa całą listę numerowaną |
| `ip access-list standard \| extended <nazwa>` | tworzy listę nazwaną (albo otwiera istniejącą) i przechodzi do dopisywania reguł permit / deny |
| `no ip access-list standard \| extended <nazwa>` | usuwa listę nazwaną |
| `no ip dhcp pool <nazwa>` | usuwa pulę DHCP |
| `ip nat inside source static <adres lokalny> <adres globalny>` | NAT statyczny 1:1 – host z sieci wewnętrznej widoczny z zewnątrz pod adresem globalnym |
| `no ip nat inside source static <adres lokalny>` | usuwa NAT statyczny |
| `ip nat pool <nazwa> <pierwszy adres> <ostatni adres> [netmask <maska>]` | pula adresów globalnych dla NAT dynamicznego (maska jest tylko informacją) |
| `no ip nat pool <nazwa>` | usuwa pulę NAT |
| `ip nat inside source network <sieć> <maska> pool <nazwa> [overload] \| interface <if> overload` | NAT dynamiczny (adres z puli) albo PAT – wiele hostów pod jednym adresem; uproszczenie: zamiast listy dostępu podajesz od razu sieć wewnętrzną |
| `no ip nat inside source network <sieć> <maska>` | usuwa regułę NAT dynamicznego / PAT dla sieci |
| `tunnel <nazwa> mode 6in4 \| 4in6 source <adres> destination <adres>` | tworzy tunel (polecenie symulatora); potem interface <nazwa> i adres po stronie tunelu |
| `no tunnel <nazwa>` | usuwa tunel |
| `nat64 prefix <prefiks>/96 pool <adres IPv4>` | włącza NAT64: pakiety IPv6 do prefiksu wychodzą jako IPv4 z adresu pool |
| `no nat64` | wyłącza NAT64 |
| `no interface <podinterfejs>` | usuwa podinterfejs routera (np. g0/1.10) |

**`R1(config-if)#` – polecenia w trybie konfiguracji interfejsu (config-if)**

| Polecenie | Co robi |
|---|---|
| `exit` | o jeden tryb w górę (z interfejsu do config, z config do #) |
| `end` | koniec konfiguracji – powrót prosto do trybu uprzywilejowanego (#) |
| `interface <nazwa>` | przejście do konfiguracji interfejsu: pełna nazwa albo skrót (GigabitEthernet0/1, gi0/1, g0/1, tun0) |
| `interface range <interfejs> - <numer> [, <interfejs> …]` | kilka interfejsów naraz, np. g0/1 - 4, g0/6 – kolejne polecenia działają na każdym z nich |
| `ip address <adres> <maska>` | adres IPv4 interfejsu (zastępuje poprzedni); można też pisać 192.168.1.1/24 |
| `no ip address` | usuwa adres IPv4 interfejsu |
| `ipv6 address <adres>/<długość>` | dodaje adres IPv6 (link-local fe80:: powstaje sam) |
| `no ipv6 address <adres>/<długość>` | usuwa adres IPv6 |
| `shutdown` | wyłącza interfejs (kabel zostaje, ale nic nim nie przechodzi) |
| `no shutdown` | włącza interfejs; port zablokowany po naruszeniu zostaje też odblokowany |
| `encapsulation dot1q <numer VLAN-u> [native]` | podinterfejs obsługuje ten VLAN: ramki wychodzą ze znacznikiem 802.1Q (native – bez znacznika) |
| `ip access-group <lista> in \| out` | przypina listę ACL do interfejsu: in – pakiety wchodzące, out – wychodzące |
| `no ip access-group [<lista>] in \| out` | odpina listę ACL od interfejsu |
| `description <tekst>` | opis portu, np. „do sali 12” – widać go w show interfaces status i w konfiguracji |
| `no description` | usuwa opis portu |
| `ip helper-address <adres serwera DHCP>` | przekaźnik DHCP: zapytania klientów z tej sieci router wysyła do serwera w innej sieci |
| `no ip helper-address` | wyłącza przekaźnik DHCP na interfejsie |
| `ip nat inside` | interfejs od strony sieci wewnętrznej (prywatnej) |
| `ip nat outside` | interfejs od strony sieci zewnętrznej (publicznej) |
| `no ip nat inside` | zdejmuje oznaczenie inside |
| `no ip nat outside` | zdejmuje oznaczenie outside |
| `ip ospf cost <koszt>` | koszt OSPF interfejsu (domyślnie 10) – OSPF wybiera ścieżkę o najmniejszej sumie kosztów |
| `loss <0–100>` | polecenie symulatora: procent ramek gubionych na kablu tego interfejsu |

**`R1(config-router)#` – polecenia w trybie konfiguracji RIP (config-router)**

| Polecenie | Co robi |
|---|---|
| `exit` | o jeden tryb w górę (z interfejsu do config, z config do #) |
| `end` | koniec konfiguracji – powrót prosto do trybu uprzywilejowanego (#) |
| `network <sieć> [<maska>]` | RIP działa na interfejsach z adresem z tej sieci; bez maski – maska klasowa (A /8, B /16, C /24) |
| `no network <sieć> [<maska>]` | wyłącza RIP dla sieci |
| `version 2` | symulator zna tylko RIP w wersji 2 – to tylko potwierdzenie |

**`R1(config-router)#` – polecenia w trybie konfiguracji OSPF (config-router)**

| Polecenie | Co robi |
|---|---|
| `exit` | o jeden tryb w górę (z interfejsu do config, z config do #) |
| `end` | koniec konfiguracji – powrót prosto do trybu uprzywilejowanego (#) |
| `network <sieć> <maska odwrotna> area <nr>` | OSPF na interfejsach z adresem z tej sieci; maska odwrotna 0.0.0.255 to /24 |
| `no network <sieć> <maska odwrotna> [area <nr>]` | wyłącza OSPF dla sieci |
| `router-id <adres>` | identyfikator routera OSPF (bez niego – najwyższy adres interfejsu) |

**`R1(dhcp-config)#` – polecenia w trybie konfiguracji puli DHCP (dhcp-config)**

| Polecenie | Co robi |
|---|---|
| `exit` | o jeden tryb w górę (z interfejsu do config, z config do #) |
| `end` | koniec konfiguracji – powrót prosto do trybu uprzywilejowanego (#) |
| `interface <nazwa>` | przejście do konfiguracji interfejsu: pełna nazwa albo skrót (GigabitEthernet0/1, gi0/1, g0/1, tun0) |
| `ip dhcp pool <nazwa>` | tworzy albo zmienia pulę DHCP; potem network, default-router, range, dns-server |
| `network <sieć> <maska>` | sieć, z której pula wydaje adresy |
| `default-router <adres bramy>` | brama domyślna przekazywana klientom |
| `dns-server <adres>` | serwer DNS przekazywany klientom |
| `range <pierwszy adres> <ostatni adres>` | zawęża wydawane adresy do zakresu (dodatek symulatora; bez niego pula obejmuje całą sieć minus ip dhcp excluded-address) |

**`R1(config-ext-nacl)#` – polecenia w trybie konfiguracji listy ACL (config-ext-nacl / config-std-nacl)**

| Polecenie | Co robi |
|---|---|
| `exit` | o jeden tryb w górę (z interfejsu do config, z config do #) |
| `end` | koniec konfiguracji – powrót prosto do trybu uprzywilejowanego (#) |
| `interface <nazwa>` | przejście do konfiguracji interfejsu: pełna nazwa albo skrót (GigabitEthernet0/1, gi0/1, g0/1, tun0) |
| `ip access-list standard \| extended <nazwa>` | tworzy listę nazwaną (albo otwiera istniejącą) i przechodzi do dopisywania reguł permit / deny |
| `permit <reguła>` | reguła przepuszczająca, np. permit ip any any albo permit tcp any any established |
| `deny <reguła>` | reguła odrzucająca, np. deny ip 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255 |

**Przykładowa sesja**

```text
R1> show ip interface brief
styl systemu Słupki |.|.|

Interfejs           Adres                       Sieć            Rodzaj
------------------  --------------------------  --------------  ------
GigabitEthernet0/0  192.168.1.1/24              192.168.1.0/24  IPv4
GigabitEthernet0/0  fe80::ca:6ff:fef4:74a1/64   link-local      IPv6
GigabitEthernet0/1  10.0.12.1/30                10.0.12.0/30    IPv4
GigabitEthernet0/1  fe80::ef:79ff:fe76:74a2/64  link-local      IPv6
GigabitEthernet0/2  10.0.13.1/30                10.0.13.0/30    IPv4
GigabitEthernet0/2  fe80::3eff:fed4:74a3/64     link-local      IPv6
GigabitEthernet0/3  fe80::ea:8eff:fe31:74a4/64  link-local      IPv6
R1> enable
R1# configure terminal
R1(config)# interface GigabitEthernet0/3
R1(config-if)# ip address 10.0.99.1 255.255.255.0
R1(config-if)# no shutdown
R1(config-if)# exit
R1(config)# ip route 172.16.0.0 255.255.0.0 10.0.12.2
styl systemu Słupki |.|.|

Dodano trasę 172.16.0.0/16 przez 10.0.12.2
R1(config)# router ospf 1
R1(config-router)# network 10.0.0.0 0.255.255.255 area 0
styl systemu Słupki |.|.|

OSPF: sieć 10.0.0.0/8 w obszarze 0 – interfejsy: GigabitEthernet0/1, GigabitEthernet0/2, GigabitEthernet0/3
R1(config-router)# exit
R1(config)# ip dhcp pool GOSCIE
R1(dhcp-config)# network 10.0.99.0 255.255.255.0
styl systemu Słupki |.|.|

Pula GOSCIE czeka na: default-router.
R1(dhcp-config)# default-router 10.0.99.1
styl systemu Słupki |.|.|

Pula GOSCIE: 10.0.99.0/24, brama 10.0.99.1, zakres 10.0.99.1–10.0.99.254
R1(dhcp-config)# range 10.0.99.100 10.0.99.150
styl systemu Słupki |.|.|

Pula GOSCIE: 10.0.99.0/24, brama 10.0.99.1, zakres 10.0.99.100–10.0.99.150
R1(dhcp-config)# end
R1# show ip route
styl systemu Słupki |.|.|

Typ  Sieć docelowa   Następny skok  Interfejs           Stan
---  --------------  -------------  ------------------  ----------
C    192.168.1.0/24  bezpośrednio   GigabitEthernet0/0  aktywna
C    10.0.12.0/30    bezpośrednio   GigabitEthernet0/1  aktywna
C    10.0.13.0/30    bezpośrednio   GigabitEthernet0/2  aktywna
C    10.0.99.0/24    bezpośrednio   GigabitEthernet0/3  nieaktywna
S    172.16.0.0/16   10.0.12.2      GigabitEthernet0/1  aktywna

C – sieć podłączona bezpośrednio, S – statyczna, S* – domyślna, N – prefiks NAT64
R1# show running-config
styl systemu Słupki |.|.|

! bieżąca konfiguracja
hostname R1
!
interface GigabitEthernet0/0
 ip address 192.168.1.1 255.255.255.0
 no shutdown
!
interface GigabitEthernet0/1
 ip address 10.0.12.1 255.255.255.252
 no shutdown
!
interface GigabitEthernet0/2
 ip address 10.0.13.1 255.255.255.252
 no shutdown
!
interface GigabitEthernet0/3
 ip address 10.0.99.1 255.255.255.0
 no shutdown
!
router ospf 1
 network 10.0.0.0 0.255.255.255 area 0
!
ip dhcp pool GOSCIE
 network 10.0.99.0 255.255.255.0
 default-router 10.0.99.1
 range 10.0.99.100 10.0.99.150
!
ip route 172.16.0.0 255.255.0.0 10.0.12.2
end
```

**Błędy i podpowiedzi**

```text
R1> configure terminal
styl systemu Słupki |.|.|

błąd: „configure terminal” działa w trybie uprzywilejowanym (#)
sugestia: enable

pomoc: ? albo help
```

```text
R1# show ip
styl systemu Słupki |.|.|

błąd: polecenie „show ip” jest niepełne
sugestia: dalej: access-lists | interface | route | dhcp | nat | rip | ospf

pomoc: ? albo help
```

```text
R1# sh ip rute
styl systemu Słupki |.|.|

błąd: po „sh ip” nie znam słowa „rute”
sugestia: czy masz na myśli „route”

pomoc: ? albo help
```

```text
R1# c
styl systemu Słupki |.|.|

błąd: „c” pasuje do kilku słów: configure, copy, clear
sugestia: dopisz kolejne litery

pomoc: ? albo help
```

```text
R1(config)# hostnme R9
styl systemu Słupki |.|.|

błąd: nie znam polecenia „hostnme” w trybie konfiguracji (config)
sugestia: czy masz na myśli „hostname”

pomoc: ? albo help
```

```text
R1(config)# ip address 10.0.0.1 255.255.255.0
styl systemu Słupki |.|.|

błąd: „ip address” działa w trybie konfiguracji interfejsu (config-if)
sugestia: interface <nazwa>  (w trybie config)

pomoc: ? albo help
```

### Przełącznik

**`SW1>` – polecenia w trybie podstawowym (>)**

| Polecenie | Co robi |
|---|---|
| `enable` | przejście do trybu uprzywilejowanego (#) – pełny podgląd i dostęp do konfiguracji |
| `exit` | koniec sesji – terminal wraca do trybu podstawowego |
| `show interfaces trunk` | porty trunk: VLAN natywny i przepuszczane VLAN-y |
| `show running-config [interface <nazwa>]` | bieżąca konfiguracja zapisana poleceniami Słupków (tylko w trybie #); z interface – tylko jeden port |
| `show interfaces [<nazwa>]` | interfejsy: stan, łącze, adres MAC; z nazwą – szczegóły jednego portu |
| `show interfaces status` | wszystkie interfejsy w jednej tabeli: opis, stan, prędkość, VLAN i co jest po drugiej stronie kabla |
| `show mac address-table [dynamic] [interface <port> \| vlan <numer>]` | adresy MAC nauczone na portach; można zawęzić do portu albo VLAN-u (wszystkie wpisy są dynamiczne) |
| `show mac address-table count` | ile adresów MAC przełącznik zna w każdym VLAN-ie |
| `show vlan [brief \| id <numer>]` | VLAN-y i przypisane do nich porty; id – jeden VLAN |
| `show port-security [interface <port>]` | zabezpieczenia przełącznika: ochrona DHCP, SAVI, RA-Guard, limity MAC, 802.1X; z interface – jeden port |
| `show ip dhcp snooping binding` | powiązania IP ↔ MAC ↔ port zebrane z odpowiedzi DHCP i dopisane ręcznie |
| `show ip dhcp snooping` | czy ochrona DHCP jest włączona i które porty są zaufane |
| `show ip source binding` | powiązania, z których korzysta SAVI (weryfikacja źródła) |
| `show dot1x` | porty z 802.1X i kto jest na nich zalogowany |

**`SW1#` – polecenia w trybie uprzywilejowanym (#)**

| Polecenie | Co robi |
|---|---|
| `disable` | powrót do trybu podstawowego (>) |
| `configure terminal` | wejście w konfigurację urządzenia; zmiany działają od razu |
| `exit` | koniec sesji – terminal wraca do trybu podstawowego |
| `write memory` | zapis konfiguracji – w symulatorze projekt zapisuje się sam, więc to tylko potwierdzenie |
| `copy running-config startup-config` | to samo co write memory |
| `show interfaces trunk` | porty trunk: VLAN natywny i przepuszczane VLAN-y |
| `show running-config [interface <nazwa>]` | bieżąca konfiguracja zapisana poleceniami Słupków (tylko w trybie #); z interface – tylko jeden port |
| `show interfaces [<nazwa>]` | interfejsy: stan, łącze, adres MAC; z nazwą – szczegóły jednego portu |
| `show interfaces status` | wszystkie interfejsy w jednej tabeli: opis, stan, prędkość, VLAN i co jest po drugiej stronie kabla |
| `show mac address-table [dynamic] [interface <port> \| vlan <numer>]` | adresy MAC nauczone na portach; można zawęzić do portu albo VLAN-u (wszystkie wpisy są dynamiczne) |
| `show mac address-table count` | ile adresów MAC przełącznik zna w każdym VLAN-ie |
| `show vlan [brief \| id <numer>]` | VLAN-y i przypisane do nich porty; id – jeden VLAN |
| `show port-security [interface <port>]` | zabezpieczenia przełącznika: ochrona DHCP, SAVI, RA-Guard, limity MAC, 802.1X; z interface – jeden port |
| `show ip dhcp snooping binding` | powiązania IP ↔ MAC ↔ port zebrane z odpowiedzi DHCP i dopisane ręcznie |
| `show ip dhcp snooping` | czy ochrona DHCP jest włączona i które porty są zaufane |
| `show ip source binding` | powiązania, z których korzysta SAVI (weryfikacja źródła) |
| `show dot1x` | porty z 802.1X i kto jest na nich zalogowany |
| `clear mac address-table [dynamic] [interface <port> \| vlan <numer>]` | czyści tablicę MAC (całą, jednego portu albo VLAN-u) – przełącznik uczy się adresów od nowa |
| `clear port-security <port>` | odblokowuje port wyłączony po naruszeniu limitu MAC |

**`SW1(config)#` – polecenia w trybie konfiguracji (config)**

| Polecenie | Co robi |
|---|---|
| `exit` | o jeden tryb w górę (z interfejsu do config, z config do #) |
| `end` | koniec konfiguracji – powrót prosto do trybu uprzywilejowanego (#) |
| `hostname <nazwa>` | zmienia nazwę urządzenia (widać ją w znaku zachęty) |
| `interface <nazwa>` | przejście do konfiguracji interfejsu: pełna nazwa albo skrót (GigabitEthernet0/1, gi0/1, g0/1, tun0) |
| `interface range <interfejs> - <numer> [, <interfejs> …]` | kilka interfejsów naraz, np. g0/1 - 4, g0/6 – kolejne polecenia działają na każdym z nich |
| `vlan <numer>` | tworzy VLAN (1–4094) i przechodzi do jego konfiguracji |
| `no vlan <numer>` | usuwa VLAN; jego porty wracają do VLAN-u 1 |
| `ip dhcp snooping` | ochrona DHCP: odpowiedzi serwera DHCP przechodzą tylko przez porty zaufane |
| `no ip dhcp snooping` | wyłącza ochronę DHCP |
| `ip verify source` | SAVI: przełącznik przepuszcza tylko ramki z adresem IP przypisanym do portu |
| `no ip verify source` | wyłącza SAVI |
| `ipv6 nd raguard` | RA-Guard: ogłoszenia routera IPv6 tylko z portów zaufanych |
| `no ipv6 nd raguard` | wyłącza RA-Guard |
| `ip source binding <mac> <adres IP> interface <port>` | stałe powiązanie adresu IP i MAC z portem (dla SAVI) |
| `no ip source binding <adres IP>` | usuwa stałe powiązanie |
| `username <login> password <hasło>` | konto do logowania 802.1X na portach przełącznika |
| `no username <login>` | usuwa konto 802.1X |

**`SW1(config-if)#` – polecenia w trybie konfiguracji interfejsu (config-if)**

| Polecenie | Co robi |
|---|---|
| `exit` | o jeden tryb w górę (z interfejsu do config, z config do #) |
| `end` | koniec konfiguracji – powrót prosto do trybu uprzywilejowanego (#) |
| `interface <nazwa>` | przejście do konfiguracji interfejsu: pełna nazwa albo skrót (GigabitEthernet0/1, gi0/1, g0/1, tun0) |
| `interface range <interfejs> - <numer> [, <interfejs> …]` | kilka interfejsów naraz, np. g0/1 - 4, g0/6 – kolejne polecenia działają na każdym z nich |
| `shutdown` | wyłącza interfejs (kabel zostaje, ale nic nim nie przechodzi) |
| `no shutdown` | włącza interfejs; port zablokowany po naruszeniu zostaje też odblokowany |
| `switchport access vlan <numer>` | przypisuje port do VLAN-u |
| `no switchport access vlan` | port wraca do VLAN-u 1 |
| `switchport mode access` | port dostępowy: należy do jednego VLAN-u, ramki bez znacznika |
| `switchport mode trunk` | port trunk 802.1Q: jeden kabel niesie wiele VLAN-ów, ramki dostają znacznik z numerem VLAN-u |
| `switchport trunk allowed vlan <lista> \| add <lista> \| remove <lista> \| all \| none` | które VLAN-y przechodzą przez trunk, np. 10,20,30-32 |
| `no switchport trunk allowed vlan` | trunk znowu przepuszcza wszystkie VLAN-y |
| `switchport trunk native vlan <numer>` | VLAN natywny trunku – jego ramki idą bez znacznika (na obu końcach musi być ten sam) |
| `no switchport trunk native vlan` | VLAN natywny wraca do 1 |
| `description <tekst>` | opis portu, np. „do sali 12” – widać go w show interfaces status i w konfiguracji |
| `no description` | usuwa opis portu |
| `switchport port-security` | włącza limit adresów MAC na porcie – domyślnie 1 adres, po przekroczeniu port się wyłącza |
| `switchport port-security violation shutdown \| restrict \| protect` | co zrobić po przekroczeniu limitu: shutdown – wyłącz port; restrict i protect – odrzucaj ramki obcych adresów (w symulatorze działają tak samo) |
| `ip dhcp snooping trust` | port zaufany: wolno przez niego odpowiadać jako serwer DHCP i wysyłać ogłoszenia routera |
| `no ip dhcp snooping trust` | port znowu niezaufany |
| `switchport port-security maximum <n> [violation drop \| shutdown]` | limit adresów MAC na porcie; po przekroczeniu ramki są odrzucane albo port się wyłącza |
| `no switchport port-security` | zdejmuje limit adresów MAC |
| `dot1x port-control auto` | port przepuszcza ruch dopiero po zalogowaniu 802.1X |
| `no dot1x port-control` | wyłącza 802.1X na porcie |
| `loss <0–100>` | polecenie symulatora: procent ramek gubionych na kablu tego interfejsu |

**`SW1(config-vlan)#` – polecenia w trybie konfiguracji VLAN-u (config-vlan)**

| Polecenie | Co robi |
|---|---|
| `exit` | o jeden tryb w górę (z interfejsu do config, z config do #) |
| `end` | koniec konfiguracji – powrót prosto do trybu uprzywilejowanego (#) |
| `vlan <numer>` | tworzy VLAN (1–4094) i przechodzi do jego konfiguracji |
| `name <nazwa>` | nazwa VLAN-u |

**Przykładowa sesja**

```text
SW1> show interfaces status
styl systemu Słupki |.|.|

Interfejs  Opis  Stan        Prędkość  VLAN  Podłączony do
---------  ----  ----------  --------  ----  ---------------
Gi0/1            aktywny     1 Gb/s    1     PC1 Gi0/0
Gi0/2            aktywny     1 Gb/s    1     PC2 Gi0/0
Gi0/3            aktywny     1 Gb/s    1     SW-BIURKO Gi0/8
Gi0/4            aktywny     1 Gb/s    1     GOSC Gi0/0
Gi0/5            brak łącza  1 Gb/s    1     -
Gi0/6            brak łącza  1 Gb/s    1     -
Gi0/7            aktywny     1 Gb/s    1     OBCY Gi0/0
Gi0/8            aktywny     1 Gb/s    1     R1 Gi0/0
SW1> enable
SW1# configure terminal
SW1(config)# vlan 10
SW1(config-vlan)# name BIURO
SW1(config-vlan)# exit
SW1(config)# interface range g0/1 - 2
SW1(config-if-range)# description biurko nauczyciela
SW1(config-if-range)# switchport access vlan 10
SW1(config-if-range)# switchport port-security
SW1(config-if-range)# switchport port-security violation restrict
SW1(config-if-range)# interface GigabitEthernet0/8
SW1(config-if)# description do routera R1
SW1(config-if)# ip dhcp snooping trust
SW1(config-if)# exit
SW1(config)# ip dhcp snooping
styl systemu Słupki |.|.|

Ochrona DHCP: włączona
SW1(config)# do show vlan brief
styl systemu Słupki |.|.|

VLAN  Nazwa     Porty
----  --------  ----------------------------------------------------------------------------------------------------------------------
1     domyslny  GigabitEthernet0/3, GigabitEthernet0/4, GigabitEthernet0/5, GigabitEthernet0/6, GigabitEthernet0/7, GigabitEthernet0/8
10    BIURO     GigabitEthernet0/1, GigabitEthernet0/2
SW1(config)# end
SW1# show interfaces status
styl systemu Słupki |.|.|

Interfejs  Opis                Stan        Prędkość  VLAN  Podłączony do
---------  ------------------  ----------  --------  ----  ---------------
Gi0/1      biurko nauczyciela  aktywny     1 Gb/s    10    PC1 Gi0/0
Gi0/2      biurko nauczyciela  aktywny     1 Gb/s    10    PC2 Gi0/0
Gi0/3                          aktywny     1 Gb/s    1     SW-BIURKO Gi0/8
Gi0/4                          aktywny     1 Gb/s    1     GOSC Gi0/0
Gi0/5                          brak łącza  1 Gb/s    1     -
Gi0/6                          brak łącza  1 Gb/s    1     -
Gi0/7                          aktywny     1 Gb/s    1     OBCY Gi0/0
Gi0/8      do routera R1       aktywny     1 Gb/s    1     R1 Gi0/0
SW1# show interfaces GigabitEthernet0/1
styl systemu Słupki |.|.|

Interfejs ---------------------: GigabitEthernet0/1
Prędkość ----------------------: 1 Gb/s
Opis --------------------------: biurko nauczyciela
Stan --------------------------: włączony
Łącze -------------------------: aktywny
Adres MAC ---------------------: 02:B6:36:E2:75:0A
VLAN --------------------------: 10
Podłączony do -----------------: PC1 Gi0/0
Adresy MAC na porcie ----------: 0
SW1# show port-security interface GigabitEthernet0/1
styl systemu Słupki |.|.|

Port --------------------------: GigabitEthernet0/1
Limit adresów MAC -------------: 1
Po przekroczeniu --------------: odrzucaj ramki
Adresy MAC na porcie ----------: 0
Naruszenia --------------------: 0
Stan portu --------------------: działa
Port zaufany (DHCP, RA) -------: nie
802.1X ------------------------: wyłączone
SW1# show ip dhcp snooping
styl systemu Słupki |.|.|

Ochrona DHCP ------------------: włączona
Porty zaufane -----------------: GigabitEthernet0/8
Powiązania z DHCP -------------: 0
SW1# show mac address-table count
styl systemu Słupki |.|.|

VLAN  Adresów MAC
----  -----------
1     0
10    0

Razem: 0
SW1# clear mac address-table interface GigabitEthernet0/3
styl systemu Słupki |.|.|

Usunięto adresów MAC na porcie GigabitEthernet0/3: 0.
SW1# show running-config interface GigabitEthernet0/8
styl systemu Słupki |.|.|

interface GigabitEthernet0/8
 description do routera R1
 ip dhcp snooping trust
 no shutdown
```

**Błędy i podpowiedzi**

```text
SW1(config)# switchport access vlan 10
styl systemu Słupki |.|.|

błąd: „switchport access vlan” działa w trybie konfiguracji interfejsu (config-if)
sugestia: interface <nazwa>  (w trybie config)

pomoc: ? albo help
```

```text
SW1(config)# vlan 5000
styl systemu Słupki |.|.|

błąd: numer VLAN-u musi być liczbą od 1 do 4094
sugestia: vlan 10

pomoc: ? albo help
```

```text
SW1(config)# interface range g0/7 - 9
styl systemu Słupki |.|.|

błąd: urządzenie nie ma interfejsu „Gi0/9”
sugestia: interface range g0/1 - 4, g0/6

pomoc: ? albo help
```

```text
SW1(config-if)# switchport mode trunk
```

```text
SW1# show mac address-table vlan
styl systemu Słupki |.|.|

błąd: brakuje numeru VLAN-u
sugestia: np. show mac address-table vlan 10

pomoc: ? albo help
```

<!-- koniec: generowane -->

## Drukarka – polecenia symulatora

Drukarka nie ma własnego systemu – w terminalu działają proste polecenia symulatora (`help` pokazuje listę), np.
`show interfaces`, `show jobs`, `ip add 192.168.1.50/24 dev eth0`, `route add default via 192.168.1.1`.
Tych samych poleceń symulator używa wewnętrznie w scenariuszach (pole `config` urządzenia) – uczeń ich nie wpisuje.

## Przykład: komputer z Okienkami i serwer z Pingwinkiem

```text
C:\Users\uczen> netsh interface ip set address eth0 static 192.168.1.10 255.255.255.0 192.168.1.1
C:\Users\uczen> netsh interface ip set dns eth0 static 192.168.2.53
C:\Users\uczen> ping 192.168.2.10 -n 2
C:\Users\uczen> curl http://www.szkola.lab/

uczen@srv-dns:~$ sudo ip route add default via 192.168.2.1
uczen@srv-dns:~$ echo "www IN A 192.168.2.80" | sudo tee -a /etc/bind/db.szkola.lab
uczen@srv-dns:~$ systemctl status bind9
```

## Przykład: router dual stack

```text
R1> enable
R1# configure terminal
R1(config)# interface eth0
R1(config-if)# ip address 192.168.1.1 255.255.255.0
R1(config-if)# ipv6 address 2001:db8:1::1/64
R1(config-if)# no shutdown
R1(config-if)# interface eth1
R1(config-if)# ip address 10.0.0.1 255.255.255.252
R1(config-if)# ipv6 address 2001:db8:ff::1/64
R1(config-if)# no shutdown
R1(config-if)# exit
R1(config)# ip route 192.168.2.0 255.255.255.0 10.0.0.2
R1(config)# ipv6 route 2001:db8:2::/64 2001:db8:ff::2
R1(config)# end
R1# show ip route
```

„Okienka”, „Pingwinek” i „Słupki” to umowne nazwy trybów terminala symulatora. Symulator nie jest powiązany z producentami
systemów operacyjnych ani urządzeń sieciowych.
