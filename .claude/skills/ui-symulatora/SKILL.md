---
name: ui-symulatora
description: Projektowanie i poprawianie interfejsu symulatora netsim (React + CSS Modules) – okna urządzeń, panele, formularze, tabele, przyciski, terminal, pasek narzędzi, motyw jasny i ciemny, wersja kompaktowa. Użyj przy każdej zmianie wyglądu albo układu UI, nowym panelu lub zakładce okna urządzenia, prośbach typu „popraw wygląd”, „UI jest słabe”, „zrób ładniej”, „nowy widok/okno/panel”, oraz przy przeglądzie zrzutu ekranu aplikacji.
---

# UI symulatora

Symulator to narzędzie do nauki, a nie strona reklamowa. Uczeń ma od razu widzieć, **co może zrobić**
i **co się stało w sieci**. Dlatego interfejs ma być spokojny, gęsty, ale czytelny i spójny. Liczą się kolejność,
odstępy i stany, a nie ozdoby.

Najpierw obejrzyj, potem zmieniaj, a na koniec obejrzyj jeszcze raz. Każda zmiana UI kończy się porównaniem zrzutów
ekranu (krok 6).

## 1. Gdzie co jest

| Plik | Zawartość |
|---|---|
| `apps/web/src/theme.css` | zmienne motywu `--ifm-*` (jasny i ciemny) – jedyne źródło kolorów bazowych |
| `apps/web/src/simulator/styles.module.css` | wszystkie style symulatora; tokeny `--sim-*` w `.root` |
| `apps/web/src/simulator/DeviceWindow.tsx` | okno urządzenia: zakładki (`tabsFor`), panele (`…Panel`), prymitywy `Btn`, `Field`, `Form`, `T` (tabela), `Dot`, `Terminal` |
| `apps/web/src/simulator/Simulator.tsx` | płótno SVG, paski narzędzi, panel boczny, lista zdarzeń, diagram sekwencji |
| `apps/web/src/simulator/Details.tsx` | szczegóły ramki (warstwy, pola) |
| `apps/web/src/store/` | stan UI współdzielony (Zustand, wzór `layout.ts`) |
| `apps/web/src/store/settings.ts`, `Settings.tsx` | motyw (jasny / ciemny / jak w systemie); tokeny każdego układu i motywu: klasy `.uiLab` / `.uiConsole` w `styles.module.css` |

Zasady z AGENTS.md obowiązują i tutaj. Logika sieci jest w silniku, a UI ją tylko pokazuje i wywołuje polecenia
(`gui('…')`). Nowy wspólny stan trafia do magazynu Zustand. W pętli animacji nie tworzy się obiektów. Teksty
są po polsku, a tryby nazywają się Okienka i Pingwinek.

## 2. Typowe słabości obecnego UI (sprawdzaj je w pierwszej kolejności)

- **Przerywane ramki formularzy** (`.form { border: 1px dashed }`). Wyglądają jak szkic. Sekcja ma być kartą
  z nagłówkiem: tło `--sim-soft`, pełna ramka, nagłówek sekcji.
- **Za dużo rozmiarów**: 9 rozmiarów czcionki (10–16 px) i 7 promieni zaokrągleń. Trzymaj się skali z punktu 3.
- **Kolory wpisane na sztywno** (ok. 50 wartości `#…` w CSS). Nowe style używają wyłącznie tokenów. Kolor spoza
  motywu najpierw dodaj jako token w `.root`, w obu motywach.
- **Wyłączony przycisk główny** wygląda jak aktywny, tylko blady („Ping” bez adresu). Wyłączony przycisk ma być
  wyraźnie nieaktywny, a pole, którego brakuje, ma to podpowiadać (placeholder, opis).
- **Pusty stan** to tylko szary tekst w czarnym prostokącie. Pusty stan mówi, co zrobić, żeby coś się pojawiło,
  i nie zajmuje pół okna.
- **Stopka okna** ucina zdanie (`text-overflow: ellipsis`) i ma w sobie dwie informacje naraz. Jedna informacja
  w stopce, pełna treść w `title`.
- **Tabele na wąskim ekranie**: ostatnia kolumna z przyciskiem jest ucięta („Us…” zamiast „Usuń”). Akcja wiersza
  ma się zmieścić: ikona z `aria-label` albo przeniesienie akcji pod wiersz w `.winCompact`.
- **Nawigacja okna**: element pod kursorem i element aktywny ledwo się od siebie różnią. Aktywny ma być
  jednoznaczny (kolor + grubość), a hover tylko delikatny.

## 3. Tokeny – skala, której się trzymasz

Tokeny są zdefiniowane w `.root` w `styles.module.css`: `--sim-fs-xs/sm/md/lg` (czcionki), `--sim-r-xs/sm/md/lg/pill`
(promienie), `--sim-sp-1…5` (odstępy), `--sim-control-h` (wysokość kontrolki), `--sim-z-*` (warstwy). W CSS używaj tokenu,
nie liczby. Brakujące dodaj tam, a nie w pojedynczym komponencie. Przycisk to zawsze `<Button>`, zakładki `<Tabs>`
(`simulator/ui/`, skill `atomic-design`).

| Rodzaj | Wartości | Użycie |
|---|---|---|
| odstęp | `4 · 8 · 12 · 16 · 24` px | wewnątrz kontrolek 4–8, między polami 8, między sekcjami 12–16, krawędź okna 12 |
| czcionka | `11` (etykiety, podpisy) · `12` (tabele, pomocnicze) · `13` (treść, przyciski, pola) · `15` (nagłówek okna) | żadnych 10.5 / 11.5 / 12.5 w nowym kodzie |
| grubość | `400` · `600` (nagłówki, aktywne) · `700` (tylko tytuł okna) | |
| promień | `6` (kontrolki) · `8` (karty, sekcje) · `12` (okna) · `999px` (chipy) | |
| kolor | `--sim-fg`, `--sim-muted`, `--sim-border`, `--sim-soft`, `--sim-soft2`, `--sim-bg`, `--sim-primary`, `--sim-primary-fg`, `--sim-good`, `--sim-bad` | stany ostrzeżeń: dodaj `--sim-warn`; kolory protokołów: `PROTO_COLORS` z silnika |
| cień | jeden poziom: okna pływające; reszta płaska | |
| czcionka stała | `--sim-mono` | terminal, adresy, wartości do skopiowania |

Każdą zmianę tokenów i paneli sprawdź w motywie jasnym i ciemnym – zrzuty `ui:shots` robią oba. Na ekranie
węższym niż 940 px oba układy wracają do jednej kolumny z oknem urządzenia nad schematem.

Wysokość kontrolek: pole, select i przycisk w jednym wierszu mają **tę samą wysokość** (28 px) i wyrównują się do dołu.

## 4. Wzorce komponentów

**Okno urządzenia** (`.win`):
```
┌ ikona  PC1  Komputer        System: [Okienka ▾]      ✎  ✕ ┐  tytuł: 15 px / 700, tło --sim-soft2
├──────────────┬─────────────────────────────────────────────┤
│ Narzędzia  ◀ │ ┌ Łączność ──────────────────────────────┐ │  nawigacja: 13 px, aktywna = --sim-primary
│ Interfejsy   │ │ Adres docelowy   Pakiety                │ │  sekcja = karta z nagłówkiem (11 px, --sim-muted,
│ Adresy IP    │ │ [192.168.1.1  ]  [1 ▾]  (Ping) (Trace)  │ │  wersaliki albo 600), padding 12, odstęp 12
│ …            │ └─────────────────────────────────────────┘ │
│              │ ┌ Wynik ─────────────────────────────────┐ │  wyniki: --sim-mono 12 px, ciemne tło terminala
│              │ │ …                                      │ │  tylko tam, gdzie to naprawdę terminal
├──────────────┴─────────────────────────────────────────────┤
│ odpowiednik: ping 192.168.1.1 -n 1                         │  stopka: jedna informacja, 12 px, --sim-muted
└────────────────────────────────────────────────────────────┘
```

- **Sekcja / formularz**: tytuł sekcji, pod nim pola w wierszu (`flex-wrap`, odstęp 8). Akcja główna (`.primary`)
  stoi na końcu wiersza, akcje drugorzędne obok jako zwykłe `Btn`. Na sekcję przypada jedna akcja główna.
- **Pole** (`Field`): etykieta nad polem (11–12 px, `--sim-muted`), placeholder pokazuje przykład wartości
  (`np. 192.168.1.1`), a nie powtarza etykiety. Błędna wartość: ramka `--sim-bad` i krótki tekst pod polem.
- **Przycisk**: `Btn` (drugorzędny) albo `Btn className={styles.primary}` (główny). Wyłączony: `opacity` około 0.45,
  `cursor: not-allowed`, a w `title` wyjaśnienie dlaczego. Czasowniki: „Wyślij ping”, „Dodaj adres”, a nie samo „OK”.
- **Tabela** (`T`): nagłówki 11–12 px `--sim-muted`, wiersze 12 px. Akcje w ostatniej kolumnie wyrównane do prawej.
  Pusty stan to jedno zdanie z instrukcją („Brak tras – dodaj bramę poniżej”).
- **Status** (`Dot`): kolor i tekst (`title` + etykieta obok, jeśli jest miejsce). Sam kolor to za mało.
- **Terminal**: ciemne tło zostaje także w jasnym motywie. Kolory `t_*`: wynik, `błąd:` czerwony, `sugestia:`
  i `pomoc:` niebieski, nagłówek „styl systemu …” wyróżniony. Wygląd poleceń opisuje skill `szablon-polecenia`.
- **Pusty stan panelu**: ikona albo krótki tytuł, jedno zdanie, co zrobić, i ewentualnie przycisk. Nie jako
  wielki pusty blok.

## 5. Stany, dostępność, motyw

- Każda kontrolka ma stany: zwykły, `:hover`, `:focus-visible` (obrys `--sim-primary`, już w `.root`),
  `:disabled` i aktywny/wybrany. Sprawdź je wszystkie.
- Kontrast tekstu co najmniej 4.5:1 (WCAG 2.2, 1.4.3), także `--sim-muted` w ciemnym motywie i tekst na `--sim-primary`.
- Wszystko jest dostępne z klawiatury: Tab po kolei, Enter wysyła formularz (`Form`), Escape zamyka okno.
- Przyciski z samą ikoną mają `aria-label` i `title`. Pola mają `<label>`. Tabele mają `<th>`.
- Każdą zmianę sprawdź w **obu motywach** i w **wersji kompaktowej** (`.winCompact`, wąski ekran: nawigacja
  okna jest wtedy poziomym paskiem).
- Animacje są krótkie (150–200 ms), tylko dla `opacity`/`transform` i z `prefers-reduced-motion`.

## 6. Sposób pracy

1. **Zrzuty „przed”**: `npm run ui:shots -- before` zapisuje do `.shots/before/` widoki w motywie jasnym i ciemnym,
   na szerokim i wąskim ekranie (okno PC1: Narzędzia, Interfejsy, Adresy IP, Terminal; okno serwera; cały ekran).
2. **Obejrzyj je** (Read na pliku PNG) i wypisz problemy według wagi: czytelność i błędy działania →
   spójność (tokeny, wysokości, odstępy) → estetyka.
3. Zmieniaj najpierw **tokeny i prymitywy** (`Btn`, `Field`, `Form`, `T`, `.win*`), a dopiero potem pojedyncze panele.
   Poprawka prymitywu naprawia wszystkie okna naraz.
4. Nie dokładaj wyjątków `!important` ani nowych kolorów `#…`. Gdy czegoś brakuje, dodaj token.
5. **Zrzuty „po”**: `npm run ui:shots -- after`, porównaj parami z „przed”, w obu motywach.
6. `npm run verify` i `npm run test:e2e`. Jeśli zmienił się układ, który sprawdzają testy E2E, popraw selektory
   (szukaj po rolach i etykietach, nie po klasach).
7. W odpowiedzi dla użytkownika: co się zmieniło, zrzut „po” i czego nie sprawdzono.

## 7. Lista kontrolna przed oddaniem

- [ ] tylko tokeny: żadnego nowego `#…`, `px` spoza skali ani `!important`
- [ ] pola, selecty i przyciski w jednym wierszu mają tę samą wysokość i są wyrównane
- [ ] jedna akcja główna na sekcję; wyłączony przycisk wyjaśnia (`title`), czego brakuje
- [ ] puste stany mówią, co zrobić
- [ ] hover, focus-visible, disabled i aktywny – wszystkie widoczne
- [ ] motyw jasny i ciemny, szeroki i wąski ekran – zrzuty obejrzane
- [ ] teksty po polsku, prostym językiem; Okienka i Pingwinek zamiast nazw handlowych
- [ ] logika sieci nie trafiła do UI; wspólny stan jest w Zustand
- [ ] `npm run verify` i `npm run test:e2e` przechodzą

Na jakim poziomie zbudować element (atom, molekuła, organizm, szablon) i jak zrobić inwentarz oraz audyt spójności –
skill `atomic-design`. Do oceny gotowego ekranu „okiem projektanta” możesz dodatkowo użyć zainstalowanych skilli ogólnych (np. `frontend-design`,
`ui-review`). Ten skill ma pierwszeństwo, bo zna tokeny i prymitywy tej aplikacji.
