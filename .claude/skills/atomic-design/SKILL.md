---
name: atomic-design
description: Budowanie i ocena interfejsu netsim według metodyki Atomic Design (Brad Frost) – atomy, molekuły, organizmy, szablony, strony, inwentarz interfejsu i system projektowy. Użyj przy pytaniach „czy UI jest spójne”, „zrób audyt interfejsu”, „wydziel komponent”, „nowy przycisk/pole/okno/panel”, „biblioteka komponentów”, „design system”, przy dodawaniu nowego elementu UI (najpierw sprawdź, czy już istnieje) i przy porównaniu szerokiego i wąskiego ekranu.
---

# Atomic Design w netsim

Atomic Design to metodyka Brada Frosta (książka *Atomic Design*, 2016, atomicdesign.bradfrost.com). Interfejs
nie składa się ze stron, tylko z **systemu części**. Małe części łączą się w większe, a strony są tylko jednym
z wielu użyć tych samych części. Poniżej jest nasza interpretacja metodyki dla tej aplikacji, a nie streszczenie
książki. Szczegóły wyglądu (tokeny, skala, stany) opisuje skill `ui-symulatora`. Ten skill mówi, **na jakim poziomie**
coś zbudować, **gdzie** to umieścić i **jak sprawdzić**, czy system jest spójny.

## 1. Pięć poziomów

| Poziom | Czym jest | W netsim (przykłady) | Pytanie kontrolne |
|---|---|---|---|
| **Atom** | najmniejsza część, która nie ma sensu po rozbiciu; wygląd wyłącznie z tokenów | przycisk, pole tekstowe, select, checkbox, etykieta, kropka stanu (`Dot`), chip protokołu, ikona urządzenia, token koloru/odstępu | Czy da się go użyć w dowolnym miejscu bez zmiany kodu? |
| **Molekuła** | kilka atomów, które razem robią **jedną** rzecz | pole z etykietą (`Field`), wiersz formularza z przyciskiem (`Form`), pole wyszukiwania adresu + „Ping”, para zakładek, filtr protokołu (checkbox + chip), przycisk paska z ikoną i podpisem | Czy ma jedno zadanie, które da się nazwać czasownikiem? |
| **Organizm** | samodzielna sekcja interfejsu złożona z molekuł | okno urządzenia (`DeviceWindow`), pasek narzędzi, szyna urządzeń (`.rail`), lista zdarzeń, diagram sekwencji, szczegóły ramki (`Details`), terminal, okno dialogowe (Ustawienia, Link), menu scenariuszy | Czy działa sam, gdy przeniesiesz go w inne miejsce układu? |
| **Szablon** | rozmieszczenie organizmów na ekranie; treść zastępcza, liczy się **struktura** | układ **Laboratorium** (szyna, schemat, panel boczny z kartami urządzeń, dół); wersja wąska (< 940 px) | Czy szablon nie wie nic o konkretnym scenariuszu? |
| **Strona** | szablon wypełniony prawdziwą treścią i w konkretnym stanie | scenariusz „Usługi” z otwartym PC1, scenariusz pusty, wariant „Interfejsy wyłączone”, motyw ciemny, terminal z błędem | Czy sprawdziliśmy przypadki skrajne: pusto, dużo, długo, błąd? |

Poziomy to model myślowy, a nie sztywne foldery. Praca nie idzie liniowo od atomów do stron. Przechodzi się między
nimi w obie strony: strona pokazuje, że atom jest za mały, więc poprawia się atom, a nie stronę.

## 2. Zasady

1. **Najpierw szukaj, potem buduj.** Zanim dodasz przycisk, pole, zakładki albo okno, sprawdź w inwentarzu (punkt 4),
   czy taki element już istnieje. Drugi wariant tej samej rzeczy to dług w systemie.
2. **Wygląd tylko z tokenów.** Atomy biorą kolory, odstępy, czcionki i promienie wyłącznie z tokenów `--sim-*`.
   Wartość wpisana na sztywno (`#…`, `13.5px`, `!important`) oznacza brak tokenu albo brak atomu.
3. **Jedna rzecz – jedna implementacja.** Każdy wzorzec (przycisk, zakładki, okno dialogowe, menu, tabela, pusty stan)
   ma jeden komponent albo jedną klasę bazową z wariantami (`primary`, `ghost`, `compact`), a nie kilka kopii.
4. **Organizm nie zależy od miejsca.** Okno urządzenia działa tak samo pływające (Laboratorium, wąski ekran) i zadokowane
   (karta w panelu bocznym). Szablon decyduje o miejscu, organizm o treści. Organizm nie sprawdza, w jakim jest
   układzie. Dostaje najwyżej właściwość wariantu (`docked`).
5. **Szablony różnią się układem, nie częściami.** Szeroki i wąski ekran używają tych samych organizmów. Różnica to
   rozmieszczenie i warianty (np. pasek z podpisami albo szyna z ikonami), a nie osobne komponenty o tym samym zadaniu.
6. **Strony testują system.** Prawdziwa treść (długie nazwy, 8 portów, adres IPv6, pusta tablica, błąd) pokazuje słabe
   miejsca atomów i molekuł. Zrzuty `npm run ui:shots` to nasze „strony” do przeglądu.
7. **Nazwy opisują zadanie, nie wygląd.** Na przykład `primary`, `danger`, `muted`, `ctab`, `winNav`, a nie `greenBtn` czy `bigBox`.
   Nazwy komponentów są po angielsku, a teksty dla ucznia po polsku.
8. **Dostępność należy do atomu.** Rola, etykieta, fokus i stan wyłączenia są wbudowane w atom (np. zakładki zawsze
   z `role="tablist"`/`tab` i `aria-selected`). Wtedy każde użycie jest poprawne.

## 3. Gdzie co leży (stan obecny i kierunek)

Gotowe atomy są w `apps/web/src/simulator/ui/`: **`Button`** (warianty `variant="primary"`, stan `on`) i **`Tabs`**
(role ARIA, klawiatura, wygaszona krawędź przy przewijaniu; `tabKeys` – sama klawiatura dla list z własnym układem, np. karty
urządzeń w panelu bocznym). Nowy przycisk to zawsze `<Button>`, nowe zakładki to `<Tabs>`. Pozostałe prymitywy (`Field`, `Form`, `T`, `Dot`)
są jeszcze wewnątrz `DeviceWindow.tsx`. Style są w jednym `styles.module.css`, tokeny skali (`--sim-fs-*`, `--sim-r-*`,
`--sim-sp-*`, `--sim-control-h`, `--sim-z-*`) w `.root`. Kierunek, gdy zmieniasz dany obszar (bez wielkich przeprowadzek
przy okazji innych zadań):

```
apps/web/src/simulator/
  ui/            atomy i molekuły: Button, Tabs (są), dalej Field, Select, Dot, Chip, EmptyState, Dialog, Popover
  …Panel.tsx     organizmy okna urządzenia (po wydzieleniu z DeviceWindow.tsx)
  DeviceWindow.tsx, EventList, Sequence…  organizmy
  Simulator.tsx  szablon Laboratorium (szeroki i wąski) i stan strony
```

Przenosząc atom, przenieś też jego style do osobnego `*.module.css` obok. Tokeny zostają w `.root`.

## 4. Inwentarz interfejsu (interface inventory)

Inwentarz to zebranie **wszystkich** wystąpień danego rodzaju elementu w jednym miejscu, żeby zobaczyć niespójności.
Rób go przed większą zmianą UI i przy audycie.

1. Zrzuty: `npm run ui:shots -- <etykieta>` (oba układy, oba motywy, szeroki i wąski).
2. Liczby z kodu (uruchom z katalogu głównego):
   ```bash
   C=apps/web/src/simulator/styles.module.css
   grep -oE 'font-size: *[^;]+' $C | sort | uniq -c | sort -rn      # rozmiary czcionek
   grep -oE 'border-radius: *[^;]+' $C | sort | uniq -c | sort -rn  # promienie
   grep -oE '#[0-9a-fA-F]{3,8}\b' $C | sort -u | wc -l              # kolory na sztywno
   grep -c '!important' $C                                          # wyjątki
   grep -c 'style={' apps/web/src/simulator/*.tsx                   # style inline
   grep -c '<button' apps/web/src/simulator/*.tsx                   # przyciski poza atomem
   grep -n 'role="tablist"\|winNav\|ctabs' apps/web/src/simulator/*.tsx  # implementacje zakładek
   ```
3. Kategorie do zebrania: przyciski, pola i selecty, zakładki, menu i wyskakujące okna, okna dialogowe, tabele,
   puste stany, chipy i znaczniki, ikony, komunikaty (podpowiedzi, błędy), stopki i paski stanu.
4. Dla każdej kategorii: ile jest wariantów, które są zamierzone (np. `primary`), a które przypadkowe.

## 5. Audyt – jak oceniać

Oceń każdy poziom w skali **0–3**: 0 – brak, 1 – pojedyncze elementy, bez systemu, 2 – system jest, ale z wyjątkami,
3 – spójny i używany wszędzie. Dla każdej oceny podaj dowód (liczba, plik:linia, zrzut).

| Poziom | Co sprawdzić |
|---|---|
| Tokeny | ile wartości poza skalą `ui-symulatora` (czcionki, promienie, odstępy, kolory `#…`, `!important`) |
| Atomy | czy przycisk, pole, select, zakładka, kropka stanu mają po jednej implementacji; stany hover/focus/disabled |
| Molekuły | czy pole z etykietą, wiersz formularza, filtr, przycisk z ikoną wyglądają i zachowują się tak samo w obu układach |
| Organizmy | czy okno urządzenia, terminal, lista zdarzeń, dialogi są niezależne od miejsca; czy dialogi i menu mają wspólną bazę (fokus, Esc, warstwa) |
| Szablony | czy szeroki i wąski ekran różnią się tylko układem; wersja wąska; nakładanie się elementów |
| Strony | prawdziwa treść: długie etykiety, ucięcia, puste stany, błędy, oba motywy |

Wynik audytu zapisz w `docs/audyt-ui.md`: tabela ocen, znaleziska (waga: **wysoka** – coś nieczytelne albo
niedostępne, **średnia** – niespójność systemu, **niska** – estetyka), plan napraw zaczynający się od atomów.

## 6. Sposób pracy przy zmianie UI

1. Ustal poziom zmiany. Atom albo token zmienia wszystko, więc sprawdź oba układy i oba motywy.
2. Sprawdź inwentarz: czy element istnieje? Jeśli tak, użyj go albo dodaj mu wariant.
3. Zbuduj od najniższego potrzebnego poziomu. Nowy organizm złożony z istniejących molekuł jest najtańszy.
4. Sprawdź na stronach: `npm run ui:shots -- before` / `after` (skill `ui-symulatora`, krok 6).
5. Lista kontrolna:
   - [ ] nie powstał drugi wariant istniejącego wzorca (przycisk, zakładki, dialog, menu, tabela)
   - [ ] atom bierze wygląd tylko z tokenów; zero nowych `#…`, `!important`, `style={…}` dla wyglądu
   - [ ] organizm działa w panelu bocznym, jako okno pływające i na wąskim ekranie bez zmian w kodzie organizmu
   - [ ] dostępność jest w atomie (role, etykiety, fokus), nie w pojedynczym użyciu
   - [ ] strony sprawdzone z prawdziwą treścią: długie nazwy, pusto, błąd, oba motywy
   - [ ] `npm run verify` i `npm run test:e2e`
