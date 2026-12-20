---
name: release
description: Wydanie nowej wersji netsim – conventional commits, PR release-please, wdrożenie na GitHub Pages, Sentry i monitoring produkcji. Użyj, gdy użytkownik chce wydać wersję, wdrożyć, sprawdzić produkcję, skonfigurować Sentry albo zrozumieć, dlaczego wdrożenie się nie udało.
---

# Release i monitoring

## Przepływ

1. Zmiany trafiają do `main` przez PR z zielonym CI (`.github/workflows/ci.yml`: verify + e2e).
2. Każdy push do `main` uruchamia `release.yml`: **release-please** aktualizuje PR „chore(main): release x.y.z”
   (wersja w `package.json`, `CHANGELOG.md`). Typ wersji wynika z commitów: `fix:` → patch, `feat:` → minor,
   `feat!:` / `BREAKING CHANGE:` → major.
3. **Scalenie PR release** = tag + GitHub Release + job `deploy`: `npm run verify`, build z `BASE_PATH=/` (własna domena z `apps/web/public/CNAME`),
   wysłanie map źródeł do Sentry (gdy jest token), usunięcie `.map`, wdrożenie na GitHub Pages.
4. Ręczne wdrożenie bieżącego `main`: Actions → „Release i wdrożenie” → Run workflow.

Nie twórz tagów ani wersji ręcznie, nie edytuj `CHANGELOG.md` – robi to release-please.

## Konfiguracja jednorazowa (właściciel repo, w ustawieniach GitHuba)

- Settings → Pages → Source: **GitHub Actions**.
- Settings → Actions → General → Workflow permissions: zezwól na tworzenie PR przez GitHub Actions.
- Monitoring błędów (opcjonalnie): zmienne `SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, sekret `SENTRY_AUTH_TOKEN`.
  Bez nich aplikacja działa normalnie, a SDK Sentry nie trafia do paczki.
- Monitoring dostępności: zmienna `PRODUCTION_URL` (np. `https://netsimlab.pl/`) – `monitor.yml` co godzinę
  uruchamia testy E2E na produkcji; niepowodzenie = e-mail z GitHuba.

## Co monitorujemy

- **Błędy JS** z kontekstem wydania `netsim@<wersja>` i czytelnymi stosami (mapy źródeł) – Sentry.
- **Core Web Vitals** (LCP, INP, CLS) jako pomiary w transakcjach Sentry (`apps/web/src/monitoring.ts`).
- **Dostępność i podstawowe działanie** – `monitor.yml`.
- **Rozmiar paczki** – budżet w `scripts/size-check.mjs`, sprawdzany w każdym CI.
