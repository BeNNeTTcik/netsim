// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Terminale systemów: Okienka i Pingwinek (komputer, serwer) oraz Słupki (router, przełącznik).
// Moduł ładuje się przez import() (loadTerminals w cli.ts) i przy wczytaniu rejestruje się w cli.ts.
import { setTerminals } from './cli';
import { OS_DOCS, SHARED_VERBS, osPrompt, osUnknown, runOsCommand } from './oscli';
import { runSlupki, slupkiComplete, slupkiPrompt } from './slupki';
import { completePath } from './linuxfs';
import { saveEdited, simToOs } from './ostools';

export { slupkiDocs } from './slupki';

setTerminals({ OS_DOCS, SHARED_VERBS, osPrompt, osUnknown, runOsCommand, runSlupki, slupkiComplete, slupkiPrompt, completePath, saveEdited, simToOs });
