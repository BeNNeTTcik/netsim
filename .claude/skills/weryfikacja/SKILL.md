---
name: weryfikacja
description: Pełne sprawdzenie zmiany w netsim przed commitem lub PR – typy, lint, format, martwy kod, testy jednostkowe, przejścia scenariuszy, tryby Windows/Linux, build, budżet rozmiaru i E2E. Użyj po każdej zmianie kodu, przed commitem, gdy użytkownik pyta „czy działa”, albo gdy CI jest czerwone.
---

# Weryfikacja

1. `npm run verify` – to samo co job „verify” w CI. Zatrzymuje się na pierwszym błędzie, kolejność:
   `typecheck → lint → format:check → knip → test → test:scenarios → test:os → test:docs → build → size`.
2. Gdy zmiana dotyka UI: `npm run test:e2e` (pierwszy raz `npx playwright install chromium`). Dla zmian wizualnych
   dodatkowo uruchom `npm run dev` i obejrzyj ekran – testy nie widzą układu.

## Jak naprawiać

| Krok | Typowa przyczyna | Naprawa |
|---|---|---|
| typecheck | błąd typów, zły import aliasu | popraw kod; alias `@netsim/engine/*` jest w 3 configach |
| lint | nowe naruszenie reguł | napraw kod; **nie** rozszerzaj `eslint-suppressions.json`. Po naprawie starego naruszenia: `npx eslint . --prune-suppressions` |
| format:check | | `npm run format` |
| knip | nieużywany eksport/plik/zależność | usuń; jeśli to publiczne API celowo bez użycia – `/** @public */` z uzasadnieniem |
| test:scenarios | zadanie niezaliczone, podpowiedź nie działa | `npx tsx packages/engine/tests/walk.ts -v` pokazuje wynik każdego polecenia |
| test:docs | `docs/cli.md` nie zgadza się z wynikami poleceń | `npm run docs:cli` i przejrzyj różnicę w `docs/cli.md` – zmiana wyniku ma być zamierzona |
| size | paczka startowa ponad budżet | code-splitting (`import()`), usuń ciężką zależność; limit podnoś tylko świadomie, w osobnym commicie |

3. Na koniec raportuj uczciwie: co przeszło, czego nie uruchomiono (np. E2E, ręczny podgląd).
