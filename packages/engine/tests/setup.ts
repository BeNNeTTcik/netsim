// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Przygotowanie testów Vitest: części ładowane w aplikacji przez import() (scenariusze, terminale) wczytujemy od razu,
// żeby testy mogły z nich korzystać synchronicznie, jak aplikacja po wczytaniu.
import { loadTerminals } from '../src/cli';
import { loadAllScenarios } from '../src/scenarios';

await Promise.all([loadAllScenarios(), loadTerminals()]);
