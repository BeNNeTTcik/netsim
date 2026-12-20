# AGENTS.md – netsim

Symulator sieci komputerowych do nauki (LAN, ARP, routing statyczny i dynamiczny, DHCP, VLAN, IPv6, NAT, NAT64,
tunele, usługi DNS/HTTP/FTP/poczta/NTP/drukowanie, bezpieczeństwo L2). Uczeń buduje topologię, wpisuje polecenia
w terminalach (Windows / Linux na komputerach i serwerach, styl z trybami enable / configure terminal na routerach
i przełącznikach) i ogląda
ruch na diagramie sekwencji. Interfejs i komunikaty są **po polsku**. Kod przeniesiony z repozytorium
`sieci-komputerowe` (komponent Docusaurusa) do samodzielnej aplikacji.

## Stos

- **TypeScript (strict)**, Node ≥ 22 (CI: wersja z `.nvmrc`), npm.
- **Vite + React 19 + Zustand** – aplikacja w `apps/web`.
- **Vitest** (jednostkowe), własne przejścia scenariuszy (`tsx`), **Playwright** (E2E).
- **ESLint** (typescript-eslint, react-hooks z regułami React Compiler), **Prettier**, **knip** (martwy kod).
- **release-please** (wersje, CHANGELOG), **GitHub Pages** (wdrożenie), **Sentry + web-vitals** (opcjonalnie).

## Układ

```
packages/engine/src/      silnik – czysty TS, bez Reacta i API przeglądarki
  model.ts                typy sieci/urządzeń, adresacja, tablica routingu, kolory i opisy protokołów
  engine.ts               klasa Sim: kolejka zdarzeń w czasie, ARP/NDP/ICMP/DHCP/DNS/RIP/OSPF/NAT/…
  apps.ts                 aplikacje klienckie i serwery (HTTP, FTP, poczta, druk)
  cli.ts                  wewnętrzny język poleceń symulatora (COMMANDS + runCommand + uzupełnianie Tab) – okna urządzeń,
                          pole config scenariuszy, drukarka
  slupki.ts               terminal routera i przełącznika (tryby >, #, config, config-if…; tłumaczy na polecenia cli.ts)
  oscli.ts, ostools.ts    tryby Windows i Linux (ipconfig, netsh, ip, ss, nc, …), osutil.ts – wspólne pomocnicze
  packs.ts                pakiety protokołów (włączanie fragmentów symulatora per lekcja)
  ipv6.ts, md5.ts         pomocnicze algorytmy
  scenarios/              jeden plik = jeden scenariusz (dane, nie kod), rejestr w index.ts, widoczność w config.ts
packages/engine/tests/    walk.ts – przejście każdego scenariusza „jak uczeń”; os.ts – tryby Windows/Linux;
                          cli-docs.ts – generator docs/cli.md (polecenia wykonywane w symulatorze)
apps/web/src/
  simulator/              UI: Simulator.tsx (płótno SVG, panele), DeviceWindow.tsx, Details.tsx, notes.tsx, icons.tsx
  store/                  magazyny Zustand (wzór: layout.ts; settings.ts – motyw)
  monitoring.ts           Sentry + Web Vitals, ładowane tylko z VITE_SENTRY_DSN
e2e/                      testy Playwright (te same służą do monitoringu produkcji)
docs/                     dokumentacja użytkownika (cli.md)
```

Silnik importuje się w UI przez alias **`@netsim/engine/<moduł>`** (np. `@netsim/engine/cli`,
`@netsim/engine/scenarios`). Alias jest skonfigurowany w `apps/web/tsconfig.json`, `apps/web/vite.config.ts`
i `vitest.config.ts` – zmieniaj go we wszystkich trzech miejscach naraz. Nie ma npm workspaces, bo dysk z repo
(exFAT) nie obsługuje dowiązań symbolicznych.

## Polecenia

| Polecenie | Co robi |
|---|---|
| `npm run dev` | serwer deweloperski (http://localhost:5173, parametry: `?scenario=dhcp&variant=…&tasks`) |
| `npm run verify` | **pełna weryfikacja** – to samo co CI: typy, lint, format, knip, testy, scenariusze, systemy, dokumentacja poleceń, build, rozmiar |
| `npm test` | Vitest (`*.test.ts` obok kodu) |
| `npm run test:scenarios` | wszystkie scenariusze przechodzone jak przez ucznia (`-v` po `--` pokazuje wyniki poleceń) |
| `npm run docs:cli` / `npm run test:docs` | zapis / sprawdzenie aktualności `docs/cli.md` (generowane z wyników symulatora) |
| `npm run test:os` | tryby Windows/Linux, `sudo`, pliki konfiguracyjne, Tab, budowanie scenariuszy |
| `npm run ui:shots -- <etykieta>` | zrzuty ekranu UI (jasny/ciemny, szeroki/wąski) do `.shots/<etykieta>/` |
| `npm run test:e2e` | Playwright na zbudowanej aplikacji (pierwszy raz: `npx playwright install chromium`) |
| `npm run lint` / `npm run format` / `npm run knip` | analiza statyczna |

## Zasady

1. **Granica silnik ↔ UI.** `packages/engine` nie importuje Reacta, Zustand, Sentry ani `window`/`document`/
   `localStorage` (pilnuje ESLint). Logika sieciowa trafia do silnika, a UI tylko ją wyświetla. Dzięki temu silnik da się
   przenieść do Web Workera i testować w Node.
2. **Stan UI w Zustand.** Nowy stan współdzielony między komponentami trafia do magazynu w `apps/web/src/store/`
   (wzór: `layout.ts`, zapis przez `persist`). Subskrybuj selektorami (`useShallow`), nie całym magazynem.
   `Simulator.tsx` ma jeszcze stan w `useState` / `useRef` + `bump()` – przy zmianach w nim przenoś kolejne części do magazynów.
3. **Baseline lintera.** `eslint-suppressions.json` zawiera stare naruszenia (głównie React Compiler w `Simulator.tsx`).
   Nowe naruszenia blokują CI. Po naprawie uruchom `npx eslint . --prune-suppressions`. **Nigdy** nie dopisuj nowych
   wyjątków przez `--suppress-all` ani `eslint-disable` bez uzasadnienia w komentarzu.
4. **Testy razem ze zmianą.** Nowe zachowanie silnika → test Vitest obok pliku. Zmiana scenariusza lub zadania → kroki
   w `packages/engine/tests/walk.ts`. Nowe polecenie Windows/Linux → przypadek w `tests/os.ts` i przykłady w `tests/cli-docs.ts` (`npm run docs:cli`). Zmiana UI → skill `ui-symulatora` (zrzuty przed/po), rozważ E2E.
5. **Wydajność.** Budżet paczki startowej: `scripts/size-check.mjs` (gzip). Ciężkie, rzadko używane części ładuj przez
   `import()`. W pętli animacji (`requestAnimationFrame` w `Simulator.tsx`) nie twórz obiektów na każdą klatkę.
6. **Zgodność z normami.** Opisy protokołów odwołują się do RFC/IEEE (`PROTO_INFO` w `model.ts`). Zachowanie symulatora
   ma być zgodne z normą albo jawnie uproszczone (napisz to w opisie).
7. **Nazwy systemów.** W tekstach widocznych dla ucznia (UI, wyniki terminala, podpowiedzi, pomoc, dokumentacja)
   tryby terminala nazywamy **Okienka** i **Pingwinek** (komputer, serwer) oraz **Słupki** (router, przełącznik) – nigdy
   nazwami handlowymi systemów ani producentów (Windows, Linux, Debian, Ubuntu, macOS, Cisco, IOS). Słupki: w stylu Słupki,
   w Słupkach, polecenia Słupków; nagłówek `styl systemu Słupki |.|.|`. Odmiana: w systemie Okienka / w Okienkach, w Pingwinku, z Pingwinkiem, Pingwinka. Polecenie: `os okienka |
   pingwinek` (stare `windows`/`linux` są przyjmowane dla zgodności). Wyjątek: prawdziwe ścieżki, które uczeń wpisuje
   (np. `C:\Windows\System32\drivers\etc\hosts`). W kodzie identyfikatory zostają: `os: 'windows' | 'linux'`.
8. **Język.** Teksty dla ucznia, komentarze i komunikaty błędów piszemy po polsku, prostym językiem. Identyfikatory w kodzie
   są po angielsku. Każdy plik źródłowy zaczyna się nagłówkiem praw autorskich (jak istniejące pliki, licencja: `LICENSE`).
9. **Własne opisy poleceń.** Pomoc (`text`, `about`), komunikaty `błąd:` i `sugestia:` to własna interpretacja działania
   polecenia w symulatorze – co robi dla ucznia, co zmienia w sieci, co jest uproszczone. **Nie** kopiujemy ani nie tłumaczymy
   opisów z oficjalnej dokumentacji (man, `/?`, strony producentów) ani oryginalnych komunikatów narzędzi
   (np. „Permission denied” → „brak uprawnień”, „Object … is unknown” → „nieznany obiekt”, „Cannot find device”).
   Układ pomocy, wyników i błędów poleceń Okienek i Pingwinka: skill `szablon-polecenia`
   (wzór: `ipconfig`).
10. **Commity w konwencji Conventional Commits** (`feat:`, `fix:`, `perf:`, `scenario:`, `refactor:`, `docs:`, `chore:`,
   `test:`, `ci:`). Z nich release-please buduje wersję i CHANGELOG.

## Skille (`.claude/skills/`)

- `nowy-scenariusz` – dodanie lub zmiana scenariusza ćwiczenia.
- `nowe-polecenie` – nowe polecenie CLI (Słupki na routerze/przełączniku albo Okienka/Pingwinek).
- `szablon-polecenia` – wygląd pomocy, wyników i błędów poleceń Okienek i Pingwinka (wzór: `ipconfig`).
- `atomic-design` – poziomy interfejsu (atom → strona), inwentarz i audyt spójności UI (ostatni audyt: `docs/audyt-ui.md`).
- `ui-symulatora` – projektowanie i poprawianie interfejsu: tokeny, prymitywy okna urządzenia, stany, motywy,
  zrzuty „przed / po” (`npm run ui:shots -- before|after`).
- `nowy-protokol` – nowy protokół lub pakiet w silniku.
- `weryfikacja` – pełne sprawdzenie zmiany przed commitem/PR.
- `release` – wydanie wersji, wdrożenie i monitoring.
