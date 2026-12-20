# Audyt interfejsu według Atomic Design

> Uwaga (grudzień 2026): układ Konsola został usunięty. Karty otwartych urządzeń z Konsoli są teraz w panelu bocznym Laboratorium. Opisy Konsoli poniżej są historyczne.

Data: 14.12.2026. Metodyka: skill `atomic-design` (Atomic Design, Brad Frost). Zakres: oba układy –
**Laboratorium** i **Konsola** – w motywie jasnym i ciemnym, na szerokim (1440 px) i wąskim (390 px) ekranie.
Dowody: zrzuty `npm run ui:shots -- atomic` (48 zrzutów w `.shots/atomic/`, katalog nie trafia do repozytorium)
i liczby z kodu (`apps/web/src/simulator/`).

## Wynik

| Poziom | Ocena (0–3) | W skrócie |
|---|---|---|
| Tokeny | **1** | tokeny kolorów są, ale skala czcionek, promieni i odstępów nie jest pilnowana |
| Atomy | **1** | dwa różne przyciski, cztery implementacje zakładek, prymitywy zamknięte w jednym pliku |
| Molekuły | **2** | `Field` i `Form` używane konsekwentnie w oknie urządzenia; drugorzędne przyciski wyglądają na wyłączone |
| Organizmy | **2** | okno urządzenia działa w trzech miejscach bez zmian; okna dialogowe i wyskakujące mają pięć osobnych implementacji |
| Szablony | **2** | Laboratorium i Konsola składają się z tych samych organizmów; oba szablony są zaszyte w jednym pliku `Simulator.tsx` |
| Strony | **1** | etykiety na schemacie nachodzą na siebie, dymek podpowiedzi zasłania urządzenia, nawigacja okna jest ucięta |

Najmocniejsza strona: **okno urządzenia jest prawdziwym organizmem**. Ten sam `DeviceWindow` działa jako okno pływające,
zadokowane w panelu bocznym Laboratorium i w panelu terminali Konsoli. Różni się tylko właściwością `docked`.
Najsłabsza strona: **atomy**. Brak jednej biblioteki podstawowych elementów sprawia, że każdy organizm buduje
przyciski i zakładki po swojemu.

## Tokeny – ocena 1

| Miara | Wartość | Cel (`ui-symulatora`) |
|---|---|---|
| rozmiary czcionki | 14 różnych (10, 10.5, 11, 11.5, 12, 12.5, 13, 14, 15, 16 px i 2 w `em`) | 4: 11 · 12 · 13 · 15 |
| promienie zaokrągleń | 13 różnych (0, 4, 6, 7, 8, 9, 10, 12, 50%, 999px…) | 4: 6 · 8 · 12 · 999px |
| wartości `padding` | 53 różne | skala 4 · 8 · 12 · 16 · 24 |
| kolory `#…` poza definicją tokenu | 30 | 0 |
| `!important` | 31 (najwięcej: `.termLine input` – 7, `.noteEdit` – 6) | 0 |
| style inline `style={…}` w TSX | 19 (Simulator 10, Details 4, notes 3) | tylko wartości dynamiczne (pozycja, kolor protokołu) |
| warstwy (`z-index`) | wpisane liczbami: 1, 5, 6, 8500, 9000, 9500, 10000 | tokeny warstw: schemat, panel, menu, dialog |

Kolory motywów są dobrze zorganizowane (`--sim-*` w `.root`, nadpisania w `.uiLab` / `.uiConsole` dla obu motywów).
Brakuje tokenów dla czcionek, promieni, odstępów i warstw. Dlatego każdy nowy element wybiera wartości sam. Przykład:
dialog Linku był przykrywany przez menu „Stan początkowy” (9000 > 400), bo warstwy nie miały wspólnej skali.

## Atomy – ocena 1

| Znalezisko | Dowód | Waga |
|---|---|---|
| **Dwa atomy przycisku** o różnych wymiarach: `.btn` (okno urządzenia: 12.5 px, promień 6, bez minimalnej wysokości) i `.tbtn` (paski: 13 px, promień 8, wysokość 28 px) | `styles.module.css:322`, `:967` | średnia |
| **Prymitywy zamknięte w organizmie**: `Btn`, `Field`, `Form`, `T`, `Dot` są zdefiniowane w `DeviceWindow.tsx` i nigdzie indziej niedostępne; `Simulator.tsx` ma 37 surowych `<button>` | `DeviceWindow.tsx:292–360` | średnia |
| **Cztery implementacje zakładek**: nawigacja okna (`.winNav`), karty terminali Konsoli (`.ctabs`), zakładki panelu bocznego, zakładki dolnego panelu (`.tabs`) | `DeviceWindow.tsx:248`, `Simulator.tsx:1500, 1526, 1933` | średnia |
| **Nawigacja okna bez ról**: `.winNav` nie ma `role="tablist"` ani `aria-selected`/`aria-current` – aktywną zakładkę widać tylko po kolorze | `DeviceWindow.tsx:248–254` | **wysoka** (dostępność) |
| Kropka stanu (`Dot`) ma kolor i `title`, ale bez tekstu obok w tabelach | `DeviceWindow.tsx:325` | niska |

## Molekuły – ocena 2

- **Dobrze:** `Field` (47 użyć) i `Form` (26) dają wszędzie ten sam układ: etykieta nad polem, Enter wysyła formularz.
  Filtry protokołów (checkbox + kolorowy chip) wyglądają tak samo w obu układach.
- **Podpowiedź w polu wygląda jak wpisana wartość.** Na zrzutach `*-03-pc1-narzędzia` pole adresu jest puste, a szary
  przykład „192.168.1.1” sprawia wrażenie wypełnionego – dlatego wyłączone „Ping”, „Trace” i „nslookup” wyglądają na
  zepsute. Przyciski działają poprawnie (czekają na adres); do poprawy jest wygląd podpowiedzi (`::placeholder`). Waga: średnia.
- **Karta formularza** ma przerywaną ramkę (`.form { border: 1px dashed }`), co wygląda jak szkic. Znane z `ui-symulatora`.

## Organizmy – ocena 2

- **Dobrze:** `DeviceWindow` (okno pływające, zadokowane i w Konsoli), `Details`, diagram sekwencji i lista zdarzeń
  nie sprawdzają, w jakim układzie są. Okno Ustawień i okno Linku korzystają z tych samych klas (`setDialog`, `setHead`, `setFoot`).
- **Pięć osobnych nakładek** bez wspólnej bazy: `.setBackdrop` (dialogi), `.startPick` (stan początkowy), `.portPick`
  (wybór portów), `.packsPop` (pakiety), `.menuPop` (scenariusze). Obsługa klawisza Esc i fokusu jest skopiowana
  w `Settings.tsx` i `ShareLink.tsx`. Brakuje organizmu `Dialog` i molekuły `Popover`. Waga: średnia.
- **Terminal ma dwa wyglądy**: w Laboratorium zawsze ciemny, w Konsoli w motywie jasnym jasny. To świadoma decyzja
  z projektu Konsoli, ale stoi w sprzeczności z zasadą „terminal zostaje ciemny” w `ui-symulatora`. Trzeba wybrać
  jedną regułę i zapisać ją w skillu. Waga: niska.

## Szablony – ocena 2

- **Dobrze:** oba szablony używają tych samych organizmów (zasada 5 skilla jest spełniona). Różnice są wariantami tego samego:
  szyna z ikonami w Laboratorium i pasek z podpisami w Konsoli. Na wąskim ekranie oba wracają do jednej kolumny.
- **Szablony nie są osobnymi częściami.** Oba układy to warunki `ui === 'console'` wewnątrz `Simulator.tsx`
  (2295 wierszy). Szablonu nie da się obejrzeć ani przetestować bez całej aplikacji.
- **Konsola powtarza nagłówek urządzenia**: karta „PC1 Okienka” i zaraz pod nią nagłówek okna „PC1 Komputer” z tym samym
  zamknięciem ✕. W zadokowanym wariancie okna nagłówek może być ukryty albo uproszczony. Waga: niska.

## Strony – ocena 1

Znaleziska z prawdziwą treścią (scenariusz „Usługi”, PC1 otwarte):

| Znalezisko | Gdzie | Waga |
|---|---|---|
| **Etykiety na schemacie nachodzą na siebie**: „SRV1” na „eth0” i na „192.168.1.10/24”, adres PC2 ucięty na krawędzi | oba układy, `*-01-ekran`, `*-03-…` | **wysoka** |
| **Dymek podpowiedzi zasłania urządzenia** (podpis PC1, adres PC2) | oba układy | średnia |
| **Nawigacja okna ucięta** bez znaku, że jest więcej: „Adresy I…” w panelu bocznym Laboratorium, „Termina…” w Konsoli | `lab-szeroki-*-03`, `console-szeroki-*-03` | średnia |
| Filtry protokołów zawijają się do drugiego wiersza (TCP, UDP, „Wyczyść zdarzenia” w osobnej linii) | oba układy, 1440 px | niska |
| Puste stany listy zdarzeń i diagramu mówią, co zrobić – **dobrze** | `*-01-ekran` | – |

## Plan napraw (od atomów w górę)

Stan: kroki 1–3 wykonane 14.12.2026 (zob. „Po naprawach” na końcu).

1. **Tokeny skali**: `--sim-fs-*` (11/12/13/15), `--sim-r-*` (6/8/12/pill), `--sim-sp-*` (4–24), `--sim-z-*`
   (schemat, panel, menu, dialog). Zamiana wartości w CSS bez zmiany wyglądu tam, gdzie to możliwe.
2. **Atom `Button`** w `simulator/ui/`: jedna klasa bazowa, warianty `primary` / zwykły / `ghost` / `compact`. Zastępuje
   `.btn` i `.tbtn`. Wyraźny stan wyłączony, drugorzędny przycisk z pełnym kontrastem tekstu.
3. **Atom `Tabs`** z `role="tablist"`, `aria-selected`, obsługą strzałek i przewijaniem z cieniem przy ucięciu. Zastępuje
   cztery obecne implementacje (naprawia ucięcie „Adresy I…” i brak ról).
4. **Organizm `Dialog` + molekuła `Popover`**: wspólna warstwa, Esc, fokus. Settings, ShareLink, stan początkowy,
   wybór portów, menu scenariuszy i pakietów na tej bazie.
5. **Przeniesienie `Btn`/`Field`/`Form`/`T`/`Dot`** z `DeviceWindow.tsx` do `simulator/ui/` i użycie ich w `Simulator.tsx`.
6. **Strony**: rozsuwanie etykiet na schemacie (nazwa, interfejs, adres), dymek podpowiedzi z przyciskiem „Rozumiem”
   i zapamiętaniem, uproszczony nagłówek zadokowanego okna w Konsoli.
7. **Katalog komponentów**: strona `?katalog`, która pokazuje atomy i molekuły we wszystkich stanach (zwykły, hover,
   fokus, wyłączony, błąd) w obu motywach. To nasza „biblioteka wzorców” w rozumieniu Atomic Design, a zarazem cel
   dla `ui:shots`.

Kroki 1–3 dają największy efekt przy najmniejszym ryzyku: naprawiają oba układy naraz, bo oba korzystają z tych samych atomów.

## Po naprawach (kroki 1–3)

| Miara | Przed | Po |
|---|---|---|
| rozmiary czcionki w px poza tokenami | 14 różnych | 0 – skala `--sim-fs-xs/sm/md/lg` + 2 tokeny schematu (`--sim-fs-canvas`, `--sim-fs-canvas-lg`) |
| promienie w px poza tokenami | 13 różnych | 0 – `--sim-r-xs/sm/md/lg/pill` |
| `z-index` wpisane liczbami | 7 wartości | 0 – `--sim-z-raised/note/overlay/picker/menu/dialog` |
| odstępy na skali | – | 92 użycia `--sim-sp-1…5`; wartości spoza skali (np. 5px, 6px, 10px) zostają do przeglądu |
| implementacje przycisku | 2 (`.btn`, `.tbtn`) + surowe `<button>` | 1 atom `ui/Button.tsx` (`variant="primary"`, `on`), 83 użycia; wysokość = pole = `--sim-control-h` |
| implementacje zakładek | 4 | atom `ui/Tabs.tsx` (okno urządzenia, panel boczny) + wspólna klawiatura `ui/tabKeys.ts` (także karty Konsoli i dolny panel) |
| role ARIA w nawigacji okna | brak | `tablist` / `tab` / `tabpanel`, `aria-selected`, `aria-controls`, strzałki, Home, End |
| ucięte zakładki | bez sygnału | wygaszona krawędź (`.tabsMoreStart/End`) i przewinięcie do wybranej zakładki |

Zostaje: krok 4 (wspólny `Dialog` / `Popover`), krok 5 (przeniesienie `Field`/`Form`/`T`/`Dot` do `ui/`), krok 6 (strony:
etykiety na schemacie, dymek podpowiedzi, `::placeholder`), krok 7 (katalog komponentów), 30 kolorów `#…` i 31 `!important`.
