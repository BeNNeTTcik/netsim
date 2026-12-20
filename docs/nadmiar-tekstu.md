# Nadmiar tekstu w interfejsie – spis i propozycje

Spis długich stałych tekstów UI (`apps/web/src`, 103 teksty, ok. 1335 słów). Teksty zawsze widoczne są już skrócone
(punkt 1). Punkt 2 to propozycje do decyzji: **U** – usuń, **S** – skróć, **K** – ukryj za kliknięciem („?”, `<details>`),
**Z** – zostaw.

## 1. Skrócone (zawsze widoczne)

| Miejsce | Przed (słowa) | Po |
|---|---|---|
| pasek podpowiedzi pod schematem, stan domyślny | 24 | „Kliknij urządzenie – okno · przeciągnij tło – przesuń · Shift+przeciągnij – zaznacz · Ctrl+kółko – powiększ” |
| pasek podpowiedzi: zaznaczenie, kabel, opis, tekst, obszar, usuwanie | 8–20 | 4–10 słów, układ „klawisz – czynność” |
| pusty schemat | 16 | „Przeciągnij urządzenie z paska po lewej.” (stary tekst mówił „u góry”, a pasek jest po lewej) |
| stopka okna urządzenia | 13–14 | „Tu zobaczysz polecenie każdej zmiany w oknie.” |
| pusty terminal | 12 | „help – lista poleceń · Tab – uzupełnij · ↑/↓ – historia” |
| pusta lista zdarzeń / diagram sekwencji | 20 / 16 | „Brak ramek. Wykonaj polecenie, np. ping.” / „Brak diagramu. …” |
| pusta karta urządzeń w panelu | 9 | „Kliknij urządzenie na schemacie.” |

## 2. Decyzje (wprowadzone)

| Nr | Miejsce | Decyzja | Teraz |
|---|---|---|---|
| 1 | stopka strony (`packages/engine/src/license.ts`) | S | „© 2026 Mateusz Dampc · Okienka, Pingwinek i Słupki to umowne nazwy, niezwiązane z żadnym producentem.” |
| 2 | Pomoc → „Jak zacząć” | S | 5 punktów po jednym zdaniu |
| 3 | szczegóły ramki: ochrona DHCP / SAVI, DNS64 / NAT64 (`Details.tsx`) | K | pierwsze zdanie, reszta po „więcej” (atom `MoreText`) |
| 4 | dymki przycisków urządzeń i narzędzi (`Simulator.tsx`) | S | np. „Router – przeciągnij na schemat”, „Połącz kablem” |
| 5 | okno nowego urządzenia – wstęp (`NewDevice.tsx`) | U | usunięty |
| 6 | okno linku – wstęp (`ShareLink.tsx`) | S | „Uczeń otworzy od razu ten scenariusz.” |
| 7 | filtr protokołów – przypis | Z | bez zmian |
| 8 | okno urządzenia → Usługi – przypis (`DeviceWindow.tsx`) | K | „Co robi wyłączenie usługi? więcej” |
| 9 | tablica routingu – legenda C / S / S* | Z | bez zmian |
| 10 | HTTPS – przypis o certyfikacie (`DeviceWindow.tsx`) | S | „Nazwa niezgodna z adresem → ostrzeżenie w przeglądarce.” |
| 11 | formularz „Opis i zadania” – przypis | Z | bez zmian |
| 12 | komunikaty po czynnościach | Z | bez zmian |

Zasada na przyszłość: tekst widoczny bez klikania – najwyżej jedno zdanie albo układ „klawisz – czynność”; dłuższe
objaśnienie – atom `MoreText` albo zakładka Pomoc.
