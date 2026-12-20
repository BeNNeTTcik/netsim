---
name: nowy-scenariusz
description: Dodaje albo zmienia scenariusz ćwiczenia w symulatorze netsim (topologia, konfiguracja urządzeń, warianty stanu początkowego, zadania z automatycznym sprawdzeniem). Użyj, gdy użytkownik prosi o nowe ćwiczenie, scenariusz, lekcję, wariant „stanu początkowego” albo zadania do istniejącego scenariusza.
---

# Nowy scenariusz

Scenariusz to **dane**, nie kod: plik w `packages/engine/src/scenarios/` opisany typem `Scenario`
z `scenarios/types.ts` (przeczytaj go najpierw, tam jest opis każdego pola).

## Kroki

1. **Wzór.** Skopiuj najbliższy istniejący scenariusz (`dhcp.ts` dla prostych, `segmentacja.ts` dla etapów z wariantami,
   `usterkiDns.ts` dla zadań typu „znajdź usterkę”). Plik eksportuje `export default defineScenario({...})`.
2. **Pola obowiązkowe:** `id` (kebab-case, unikalne), `short`, `title`, `level`, `description` (każdy wiersz = akapit),
   `packs` (tylko potrzebne pakiety z `packs.ts` – reszta symulatora znika z UI), `devices`, `tasks`.
3. **Urządzenia** w kolejności tworzenia: najpierw serwery, potem klienci. `x`, `y` na płótnie 960 × 560.
   Konfiguracja to polecenia CLI symulatora (jak w terminalu routera), jedno w wierszu – sprawdź składnię w `COMMANDS`
   w `cli.ts`. Komputer czekający na DHCP: `dhcp: true`. System: `os: 'linux'` (domyślnie Windows).
4. **Kable:** `links: [['PC1:GigabitEthernet0/0', 'SW1:GigabitEthernet0/1'], ...]`.
   Nazwy interfejsów: komputer, serwer i drukarka mają zawsze `GigabitEthernet0/0`; router domyślnie
   `GigabitEthernet0/0–0/3`, przełącznik `GigabitEthernet0/1–0/8`. Inny układ routera lub przełącznika ustawia polecenie
   `ports eth <n> gig <n> te <n>` na początku jego `config`. W kablach i poleceniach działają też skróty (`g0/1`, `te0/0`).
5. **Warianty** (`variants`, `start`) – stany początkowe, np. „bez konfiguracji”, „z usterką”, ukryty „klucz” dla
   prowadzącego (`hidden: true`). Wariant dopisuje polecenia do konfiguracji bazowej, może dodać urządzenia, kable i zadania.
6. **Zadania:** `text` dla ucznia, `hint` z poleceniem (w składni systemu urządzenia!), `check: ({ net, events }) => boolean`
   sprawdzane po każdym poleceniu. Bez `check` uczeń sam zaznacza zadanie (pytania otwarte).
7. **Rejestracja:** import i dopisanie do `SCENARIOS` w `scenarios/index.ts` (kolejność = kolejność na pasku,
   „Pusty projekt” zostaje ostatni). Jeśli ma być widoczny domyślnie – dopisz `id` do `EXTRA_SCENARIOS` w `config.ts`
   (i do komentarza z listą identyfikatorów).
8. **Przejście ucznia:** dopisz `walk('<id>', '<wariant>', [...])` w `packages/engine/tests/walk.ts`. Kroki:
   `URZĄDZENIE> polecenie` (terminal), `URZĄDZENIE# polecenie` (okno urządzenia), `!kabel A:if B:if`,
   `!usun-kabel A B`, `!router NAZWA`, `{MAC:NAZWA}` (adres MAC). Każde zadanie z `check` musi zostać zaliczone.
9. **Sprawdź:** `npm run test:scenarios` (z `-- -v`, gdy coś nie przechodzi) i `npm test` (test budowy wszystkich
   wariantów bez ostrzeżeń). Na końcu skill `weryfikacja`.
10. **Podgląd:** `npm run dev`, potem `http://localhost:5173/?scenario=<id>&tasks`.

## Pułapki

- Zmiana pliku scenariusza unieważnia zapisany w przeglądarce postęp (`scenarioSig`) – tak ma być.
- Podpowiedzi w zadaniach muszą działać dokładnie tak, jak je wpisze uczeń – `walk.ts` to sprawdza.
- Commit: `scenario: <opis>` (trafia do sekcji „Scenariusze” w CHANGELOG).
