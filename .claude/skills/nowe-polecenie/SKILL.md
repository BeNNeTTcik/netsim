---
name: nowe-polecenie
description: Dodaje albo zmienia polecenie terminala w symulatorze netsim – w trybie Słupki routera/przełącznika (slupki.ts), w trybie Windows/Linux komputera i serwera (oscli.ts, ostools.ts) albo w wewnętrznym języku symulatora (cli.ts). Użyj przy prośbach typu „dodaj polecenie X”, „obsłuż tracert/ss/netsh …”, „popraw wynik show …”, „uzupełnianie Tab”.
---

# Nowe polecenie CLI

Najpierw ustal, **gdzie** polecenie działa:

| Urządzenie | Plik | Dokumentacja polecenia |
|---|---|---|
| router, przełącznik – Słupki (terminal) | `packages/engine/src/slupki.ts` | `CMDS: Cmd[]` (tryby, słowa, `about`) |
| drukarka, okno urządzenia, `config` scenariusza (język symulatora) | `packages/engine/src/cli.ts` | `COMMANDS: CmdDoc[]` |
| komputer/serwer – Windows | `oscli.ts` (podstawowe), `ostools.ts` (narzędzia) | `WIN_DOCS` / `WIN_TOOL_DOCS` |
| komputer/serwer – Linux | `oscli.ts`, `ostools.ts` | `LINUX_DOCS` / `LINUX_TOOL_DOCS` |

## Kroki

1. **Opis (`CmdDoc`)**: `verb`, `for` (typy urządzeń), `pack` (pakiet, bez którego polecenie znika), `syntax`
   (placeholdery `<nazwa>` – z nich działa uzupełnianie Tab, patrz `slotsOf`), `text`, `examples`.
   W trybach OS także `about` – opis każdej składni (ta sama kolejność co `syntax`); z niego powstaje
   `help <polecenie>` w układzie `składnia - opis` (pilnuje `oscli.test.ts`).
   Polecenie bez opisu nie pojawi się w `help` ani w Tab.
2. **Obsługa:** w `cli.ts` – funkcja `cmdXxx(d, args, packs): CliResult` i gałąź w `runCommand`.
   **Słupki:** wpis w `CMDS` – `modes` (tryby, w których działa), `words` (słowa polecenia, skracane do jednoznacznego
   początku), `args`, `about`, `for`, `pack` i `run`, które tłumaczy polecenie na polecenie symulatora (`sim(x, '…')`).
   Logika sieciowa zostaje w `cli.ts`/`engine.ts`. Zmiana konfiguracji → także `runningConfig` (`show running-config`)
   i `simToSlupki` (odpowiednik czynności z okna). Nowy tryb → `SlupkiMode`, `SUFFIX`, `MODE_NAME`, `HOW_TO`.
   W trybach OS – wzoruj się na sąsiednim poleceniu tego samego systemu; wspólne narzędzia są w `osutil.ts`
   (`res`, `e`, `o`, `tip`, `dotted`, `didYouMean`, `suggest`, `tokens`, `NEED_ROOT` dla poleceń wymagających `sudo`).
3. **Wynik** ma układ symulatora, nie kopię systemu. **Wzór: skill `szablon-polecenia`** (pomoc, wyniki, błędy –
   na przykładzie `ipconfig`); użyj go przy każdym poleceniu Okienek i Pingwinka. `res()` składa odpowiedź OS:
   ```text
   styl systemu Okienka [][]          (Pingwinek: styl systemu Pingwinek (*)>)

   IPv4 Address ------------------: 192.168.1.100     ← dotted(): etykieta, kreski, dwukropek w kolumnie 31
   ```
   Błąd: `e('…')` → `błąd: …`, wskazówki `tip('…')` → `sugestia: …` (literówka: `didYouMean` / `suggest` →
   „czy masz na myśli „…””), a `runOsCommand` dopisuje pusty wiersz i `pomoc: help <polecenie>`. Wskazówka po
   udanym poleceniu stoi pod wynikiem, po pustym wierszu. W tekstach dla ucznia tryby to **Okienka** i **Pingwinek**
   (zasada „Nazwy systemów” w AGENTS.md). Teksty po polsku.
   **Opisy i błędy piszesz sam** (zasada „Własne opisy poleceń” w AGENTS.md): z perspektywy symulatora i ucznia, nie jako
   kopię ani tłumaczenie man / `/?` / oryginalnego komunikatu narzędzia. Nie zaglądaj do oficjalnej dokumentacji po tekst –
   najwyżej po to, jakie opcje polecenie ma.
4. **Zmiana stanu** przez `CliActions` (nie modyfikuj sieci z UI). Polecenie zmieniające konfigurację musi mieć
   odbicie w `configLines` (`show config`), a zmiana z okna urządzenia – odpowiednik w stopce (składnia systemu).
5. **Pakiety:** sprawdzaj `packs` – wyłączony pakiet = polecenie niedostępne z komunikatem o pakiecie.
6. **Testy:** przypadek w `packages/engine/tests/os.ts` (wynik, błąd, `sudo`, Tab) albo w Vitest obok pliku.
   Jeśli polecenie pojawia się w podpowiedziach zadań – `npm run test:scenarios`.
7. **Dokumentacja:** przykłady polecenia (wyniki i błędy) dopisz w `packages/engine/tests/cli-docs.ts`, potem
   `npm run docs:cli` – generator wykonuje je w symulatorze i zapisuje `docs/cli.md`. `npm run test:docs` (w `verify`)
   sprawdza, czy dokumentacja jest aktualna. Słupki: tabele trybów powstają z `CMDS`, a przebieg sesji i błędy –
   z `SLUPKI` w `cli-docs.ts`; testy w `slupki.test.ts`, kroki ucznia (z pełnym znakiem zachęty) w `tests/walk.ts`.
8. Skill `weryfikacja`. Commit: `feat(cli): …`.
