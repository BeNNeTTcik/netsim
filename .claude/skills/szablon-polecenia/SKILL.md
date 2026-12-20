---
name: szablon-polecenia
description: Szablon wyglądu polecenia terminala w trybach Okienka i Pingwinek (netsim) – układ pomocy (help), wyników i błędów na wzór ipconfig. Użyj przy pisaniu albo poprawianiu pomocy, wyniku, komunikatu błędu czy sugestii polecenia komputera lub serwera, przy przeglądzie, czy polecenie „wygląda jak ipconfig”, oraz gdy użytkownik prosi o szablon, wzór albo układ odpowiedzi polecenia.
---

# Szablon polecenia trybu systemu (Okienka, Pingwinek)

Nowe polecenie od początku do końca (obsługa, testy, Tab) prowadzi skill `nowe-polecenie` – ten skill mówi, **jak**
polecenie ma wyglądać w terminalu.

Wzór: `ipconfig` w Okienkach. Każde nowe albo zmieniane polecenie komputera i serwera ma wyglądać tak samo:
w pomocy, w wynikach, w błędach i w `docs/cli.md`. Teksty piszesz **sam** – to opis działania w symulatorze,
nie kopia ani tłumaczenie oficjalnej dokumentacji (AGENTS.md, zasada „Własne opisy poleceń”).

Znaki zachęty: Okienka `C:\Users\uczen>`, Pingwinek `uczen@<nazwa>:~$`.
Nagłówki: Okienka `styl systemu Okienka [][]`, Pingwinek `styl systemu Pingwinek (*)>`, Słupki (router, przełącznik)
`styl systemu Słupki |.|.|` – ten sam układ błędu (`błąd:` / `sugestia:` / pusty wiersz), ale ostatni wiersz to
`pomoc: ? albo help`, a polecenie bez wyniku (zmiana trybu) nie wypisuje nic.

---

## 1. Szablon (do wypełnienia)

### <polecenie>

**Pomoc**

```text
<zachęta> help <polecenie>
<nagłówek trybu>

<Co polecenie robi dla ucznia i w sieci symulatora – jedno, dwa zdania, własnymi słowami.>

  <składnia 1>          - <opis 1, małą literą, z kropką na końcu>.
  <składnia 2>          - <opis 2>.
```

**Przykłady wyników**

```text
<zachęta> <polecenie>
<nagłówek trybu>

<Grupa>:
<Etykieta> --------------------: <wartość>
<Etykieta dłuższa> ------------: <wartość>
<Etykieta bez wartości> -------:

<zachęta> <polecenie z operacją>
<nagłówek trybu>

<co zostało zrobione>

<wskazówka po udanym poleceniu, np. „po zakończeniu sprawdź: …”>

<wiersze, które dopisze symulacja później, np. przebieg DHCP>
```

**Błędy i podpowiedzi**

```text
<zachęta> <polecenie z błędem>
<nagłówek trybu>

błąd: <co poszło nie tak – własnymi słowami>

pomoc: help <polecenie>
```

```text
<zachęta> <polecenie z literówką>
<nagłówek trybu>

błąd: <co poszło nie tak>
sugestia: czy masz na myśli „<poprawne słowo>”

pomoc: help <polecenie>
```

---

## 2. Zasady układu

| Element | Zasada | W kodzie |
|---|---|---|
| nagłówek | pierwszy wiersz każdej odpowiedzi, także `help`; pod nim pusty wiersz | `res()` w `osutil.ts`, `helpFor()` w `cli.ts` |
| pomoc | pusty wiersz, opis, pusty wiersz, `  składnia  - opis` w dwóch kolumnach; zbyt długa składnia – opis w następnym wierszu | `CmdDoc.text`, `CmdDoc.about` (tyle pozycji co `syntax`) |
| wartości | `Etykieta ---…---: wartość` – dwukropek w kolumnie 31 (dłuższe etykiety przesuwają kolumnę); pusta wartość = nic po dwukropku | `dotted()` |
| grupa | `Nazwa grupy:` i pod nią wiersze `dotted`; grupy oddziela pusty wiersz | `o('Adapter GigabitEthernet0/0:')` |
| wynik czynności | jedno zdanie, co się stało (np. `GigabitEthernet0/0: wysłanie DHCP DISCOVER`) albo licznik w `dotted` (np. `Pamięć podręczna DNS ---: 0 wpisów usunięto`) | `o(...)`, `dotted(...)` |
| wskazówka po sukcesie | pod wynikiem, po pustym wierszu, bez prefiksu | `tip('…')` w wyniku bez błędu |
| błąd | `błąd: …` – co się stało i dlaczego, własnymi słowami | `e('…')` |
| sugestia | `sugestia: …` pod błędem – gotowe polecenie albo „czy masz na myśli „…”” przy literówce | `tip('…')` w wyniku z błędem; `didYouMean()`, `suggest()` |
| pomoc po błędzie | pusty wiersz i `pomoc: help <polecenie>` – dopisywane automatycznie | `withHelpLine()` w `oscli.ts` |
| polecenia z `sudo` | bez `sudo` – błąd i `sugestia: sudo <polecenie, jak je wpisano>` | `NEED_ROOT(cmdText)` |

---

## 3. Przykład wypełniony – ipconfig (wzór)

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
Link-local IPv6 Address -------: fe80::24:7eff:fe43:dc0d
IPv4 Address ------------------: 192.168.1.100
Subnet Mask -------------------: 255.255.255.0
Default Gateway ---------------: 192.168.1.1

C:\Users\uczen> ipconfig /all
styl systemu Okienka [][]

Host Name ---------------------: PC1

Adapter GigabitEthernet0/0:
MAC Address -------------------: 02:24:7E:43:DC:0D
Address Source ----------------: DHCP
IPv4 Address ------------------: 192.168.1.100
Subnet Mask -------------------: 255.255.255.0
Default Gateway ---------------: 192.168.1.1
DNS Server --------------------: 192.168.1.10
Link-local IPv6 Address -------: fe80::24:7eff:fe43:dc0d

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
Link-local IPv6 Address -------: fe80::24:7eff:fe43:dc0d
IPv4 Address ------------------:
Subnet Mask -------------------:
Default Gateway ---------------:

C:\Users\uczen> ipconfig /renew
styl systemu Okienka [][]

GigabitEthernet0/0: wysłanie DHCP DISCOVER

po zakończeniu sprawdź adres: ipconfig

DHCP: wysyłam DHCPDISCOVER (xid=0x33dbf774)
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

---

## 4. Ten sam wzór w Pingwinku – szkic

```text
uczen@pc2:~$ help resolvectl
styl systemu Pingwinek (*)>

Pokazuje i zmienia, który serwer DNS odpowiada na pytania tego komputera, i czyści zapamiętane odpowiedzi. Zmiana serwera – przez sudo.

  resolvectl status            - który serwer DNS jest ustawiony.
  resolvectl dns <if> <adres>  - wskazanie innego serwera DNS.
  resolvectl flush-caches      - zapomnienie zapamiętanych odpowiedzi DNS.

uczen@pc2:~$ resolvectl status
styl systemu Pingwinek (*)>

Link --------------------------: GigabitEthernet0/0
DNS Servers -------------------: 192.168.1.10

uczen@pc2:~$ resolvectl dns GigabitEthernet0/0 192.168.1.10
styl systemu Pingwinek (*)>

błąd: to polecenie zmienia ustawienia systemu, a zwykły użytkownik może je tylko oglądać
sugestia: sudo resolvectl dns GigabitEthernet0/0 192.168.1.10

pomoc: help resolvectl
```

---

## 5. Lista kontrolna nowego polecenia

1. `CmdDoc`: `text` (własne słowa), `syntax`, `about` – tyle opisów, ile składni.
2. Wynik przez `res(os, …)`, wartości przez `dotted()`, grupy jako `Nazwa:`.
3. Błędy: `e()` + `tip()`; literówki w opcjach i podpoleceniach – `didYouMean()` / `suggest()`.
4. Zmiana konfiguracji w Pingwinku bez `sudo` → `NEED_ROOT(cmdText)`.
5. Przykłady wyników i błędów w `packages/engine/tests/cli-docs.ts` → `npm run docs:cli`.
6. Test w `packages/engine/tests/os.ts` albo `oscli.test.ts`; na koniec skill `weryfikacja`.
