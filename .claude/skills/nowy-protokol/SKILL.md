---
name: nowy-protokol
description: Dodaje nowy protokół, usługę albo pakiet protokołów do silnika symulatora netsim (np. STP, HSRP, SNMP, ICMP redirect), razem z animacją na diagramie, opisem z normą, poleceniami i scenariuszem. Użyj przy prośbach o rozbudowę symulacji o nowe zachowanie sieciowe.
---

# Nowy protokół lub pakiet

Protokół przechodzi przez kilka warstw. Najprościej wzorować się na istniejącym protokole o podobnej budowie –
**NTP** (prosta usługa UDP klient–serwer) albo **RIP** (protokół routerów z timerami). Znajdź wszystkie miejsca:
`grep -rn "'NTP'\|ntp" packages apps`.

## Kroki

1. **Model (`model.ts`)**: dopisz nazwę do typu `Protocol`, kolor w `PROTO_COLORS`, etykietę w `PROTO_LABEL`,
   opis z warstwą i normami (RFC/IEEE, `StdRef`) w `PROTO_INFO`. Konfigurację urządzenia (pola w `Device`) dodaj
   razem z domyślną wartością w `createDevice`.
2. **Pakiet (`packs.ts`)**: nowy `PackId` albo dopisanie protokołu do istniejącego pakietu; `requires` dla zależności,
   `service` dla usług serwera.
3. **Silnik (`engine.ts`)**: zachowanie w klasie `Sim`. Zdarzenia w czasie przez `this.at(dt, fn)`, ramki jako
   `SimEvent` z `protocol` (to one rysują się na diagramie). Sprawdzaj `this.packs` – wyłączony pakiet = brak ruchu.
   Logika czysto obliczeniowa (parsowanie, algorytmy) – w osobnym module silnika z testem Vitest.
4. **Polecenia**: konfiguracja i `show` – skill `nowe-polecenie`. Pamiętaj o `configLines`.
5. **UI**: szczegóły ramki w `apps/web/src/simulator/Details.tsx` (pola nagłówka), ewentualnie zakładka w
   `DeviceWindow.tsx`. Nowy stan UI w magazynie Zustand (`apps/web/src/store/`).
6. **Scenariusz** pokazujący protokół – skill `nowy-scenariusz`.
7. **Testy:** Vitest dla logiki, krok w `walk.ts`, ewentualnie `os.ts`.
8. **Wydajność:** protokoły z timerami (hello, aktualizacje) nie mogą zalewać kolejki zdarzeń. Sprawdź, czy
   animacja w dużym scenariuszu jest płynna (`npm run dev`, karta Performance).
9. Skill `weryfikacja`. Commit: `feat(engine): …`.
