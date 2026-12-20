// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Główny komponent symulatora sieci: układ aplikacji, schemat, animacja, panele.
import React, { Suspense, lazy, useCallback, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  DeviceType,
  Network,
  PROTO_COLORS,
  PROTO_LABEL,
  Protocol,
  TYPE_LABEL,
  clone,
  connect,
  createDevice,
  firstIp,
  firstIp6,
  getDev,
  getIface,
  ifaceStatus,
  linkAt,
  emptyNetwork,
  normalizeNet,
  peerOf,
  removeDevice,
  sameIp,
  ifaceSpeed,
  shortIfName,
  isVirtual,
  PORTS_EDITABLE,
  type PortLayout,
} from '@netsim/engine/model';
import { insertBend, linkPoints, pathLength, pointAt, pointAtDist, svgPoints } from '@netsim/engine/geometry';
import { inkAt, readBackdrop } from './backdrop';
import { resolveTheme, useSettings } from '../store/settings';
import { OutputLine, Sim, SimEvent, l4Info, transportOf } from '@netsim/engine/engine';
import { startFtp, startHttp, startMailCheck, startMailSend, startPrint } from '@netsim/engine/apps';
import { CliActions, CliResult, osEquivalent, prompt, runCommand, saveFile } from '@netsim/engine/cli';
// jawnie folder scenarios/ – stary plik scenarios.ts (z poprzedniej wersji) nie może go przesłonić
import { type Clip, type KeepConfig, copyDevices, pasteClip } from '@netsim/engine/clipboard';
import {
  EXTRA_SCENARIOS,
  buildScenario,
  loadScenario as fetchScenario,
  scenarioById,
  scenarioSig,
  tasksOf,
  variantOf,
  visibleScenarios,
} from '@netsim/engine/scenarios';
import { COPYRIGHT, TRADEMARKS } from '@netsim/engine/license';
import { ScenarioInfo } from './ScenarioInfo';
import { type Lesson, lessonTasks, netFile, readNetFile } from '@netsim/engine/lesson';
import { PACKS, PROFILES, PackId, PackSet, devicesFor, matchProfile, packSet, protocolsFor, withDeps, without } from '@netsim/engine/packs';
import { DeviceGlyph, DeviceIcon, UiIcon, UiIconName } from './icons';
import { type LastCmd, type Win, tabsFor } from './deviceTabs';
import { SequenceDiagram } from './Details';
import { noteBox } from './noteGeometry';
import { Handle, NoteEditor, NoteToolbar, NotesLayer } from './notes';
import { newNote, notesOf } from '@netsim/engine/noteData';
import type { Note } from '@netsim/engine/model';
import { useShallow } from 'zustand/react/shallow';
import { useLayout } from '../store/layout';
import styles from './styles.module.css';
import { Button } from './ui/Button';
import { ProtoFilter } from './ProtoFilter';
import { tabKeys } from './ui/tabKeys';

export interface SimulatorProps {
  /** id scenariusza startowego: lan | routing | dhcp | static | vlan | services | relay | ipv6 | dual | transport | tunnel | nat64 | security | segmentacja | empty */
  scenario?: string;
  /** dodatkowe scenariusze na pasku (obok bazowych); bez tej właściwości obowiązuje lista z scenarios/config.ts */
  scenarios?: string[];
  /** wariant stanu początkowego scenariusza startowego (id z pliku scenariusza); domyślnie `start` z tego pliku */
  variant?: string;
  /** które warianty pokazać w polu „Stan początkowy” (np. bez klucza dla prowadzącego); domyślnie wszystkie */
  variants?: string[];
  /** wysokość komponentu w pikselach (gdy nie używasz `fill`) */
  height?: number;
  /** ukrywa wybór scenariusza – przydatne w lekcji o jednym temacie */
  lockScenario?: boolean;
  /** zapisywanie stanu w localStorage przeglądarki */
  persist?: boolean;
  /** wypełnia całą wysokość rodzica (strona pełnoekranowa) */
  fill?: boolean;
  /** pokazuje listę zadań scenariusza (domyślnie wyłączona – symulator jest samym narzędziem, a zadania są osobno) */
  showTasks?: boolean;
}

/** minimalny rozmiar obszaru roboczego (jednostki schematu); rośnie, gdy urządzenia zbliżają się do krawędzi */
const MIN_W = 2400;
const MIN_H = 1600;
const GROW = 480;
const ZMIN = 0.35;
const ZMAX = 2;
const round120 = (v: number) => Math.ceil(v / 120) * 120;

/** Starsze zapisy miały schemat w lewym górnym rogu – przesuwamy go na środek większego obszaru. */
function shiftOld(n: Network): Network {
  if (!n.devices.length) return n;
  const minX = Math.min(...n.devices.map((d) => d.x));
  const minY = Math.min(...n.devices.map((d) => d.y));
  if (minX < 300 && minY < 260) {
    for (const d of n.devices) {
      d.x += 720;
      d.y += 520;
    }
    for (const o of n.notes ?? []) {
      o.x += 720;
      o.y += 520;
    }
  }
  return n;
}
const STEPS_PER_SEC = 1.6;
const STORE = 'netsim:v2:';

type Tool = 'select' | 'area' | 'link' | 'delete' | 'text' | 'zone';
const SNAP = 12;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;
type Job = (s: Sim) => void;

interface Saved {
  net: Network;
  done: Record<number, boolean>;
  packs: PackSet;
  /** podpis stanu początkowego scenariusza (scenarioSig) */
  sig?: string;
  /** wariant stanu początkowego */
  variant?: string;
  /** stan odczytany z pamięci przeglądarki (a nie zbudowany od nowa) */
  restored?: boolean;
}

function load(id: string, persist: boolean, variant?: string): Saved {
  const sc = scenarioById(id);
  if (persist) {
    try {
      const raw = window.localStorage.getItem(STORE + id);
      if (raw) {
        const s = JSON.parse(raw) as Saved;
        if (s?.net?.devices && s.sig === scenarioSig(id, s.variant) && (!variant || s.variant === variant))
          return {
            net: shiftOld(normalizeNet(s.net)),
            done: s.done ?? {},
            packs: withDeps({ ...packSet(sc.packs), ...s.packs }),
            variant: s.variant,
            restored: true,
          };
      }
    } catch {
      /* brak dostępu do pamięci przeglądarki */
    }
  }
  return fresh(sc.id, variant);
}

/** buduje scenariusz od nowa; błąd w pliku scenariusza nie wyłącza symulatora – zostaje pusta sieć i komunikat w konsoli */
function fresh(id: string, variant?: string): Saved {
  const sc = scenarioById(id);
  try {
    const v = variantOf(sc, variant)?.id;
    return { net: buildScenario(sc.id, v), done: {}, packs: packSet(sc.packs), variant: v };
  } catch (e) {
    console.error(`[symulator] nie udało się zbudować scenariusza „${sc.id}”:`, e);
    return { net: emptyNetwork(), done: {}, packs: packSet(sc.packs) };
  }
}

/** Warianty widoczne na liście „Stan początkowy” (właściwość `variants` albo wszystkie bez `hidden`). */
/** Najwyższy z-index wśród otwartych okien urządzeń (nowe albo kliknięte okno dostaje o 1 więcej). */
// części ładowane przy pierwszym użyciu (import()) – nie zwiększają paczki startowej (scripts/size-check.mjs)
const loadDeviceWindow = () => import('./DeviceWindow');
const DeviceWindow = lazy(() => loadDeviceWindow().then((m) => ({ default: m.DeviceWindow })));
const Settings = lazy(() => import('./Settings').then((m) => ({ default: m.Settings })));
const ShareLink = lazy(() => import('./ShareLink').then((m) => ({ default: m.ShareLink })));
const NewDevice = lazy(() => import('./NewDevice').then((m) => ({ default: m.NewDevice })));
const PasteDialog = lazy(() => import('./PasteDialog').then((m) => ({ default: m.PasteDialog })));
const LessonEditor = lazy(() => import('./LessonEditor').then((m) => ({ default: m.LessonEditor })));
const HelpPanel = lazy(() => import('./HelpPanel').then((m) => ({ default: m.HelpPanel })));

const topZ = (ws: Win[]) => ws.reduce((m, w) => Math.max(m, w.z), 10);

function pickableVariants(id: string, allowed?: string[], current?: string) {
  return (scenarioById(id).variants ?? []).filter((v) => v.id === current || (allowed ? allowed.includes(v.id) : !v.hidden));
}

export default function Simulator({
  scenario = 'lan',
  scenarios,
  variant: startVariant,
  variants: allowedVariants,
  height = 860,
  lockScenario = false,
  persist = true,
  fill = false,
  showTasks = false,
}: SimulatorProps) {
  const [scenarioId, setScenarioId] = useState(scenarioById(scenario).id);
  const initial = useMemo(() => load(scenarioId, persist, startVariant), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [variant, setVariant] = useState<string | undefined>(initial.variant);
  // okno wyboru stanu początkowego: przy pierwszym otwarciu scenariusza z wariantami (bez zapisanego postępu)
  const [pickStart, setPickStart] = useState(() => !initial.restored && !startVariant && pickableVariants(scenarioId, allowedVariants).length > 1);
  // sieć do renderowania jest w stanie; netRef – ta sama sieć dla obsługi zdarzeń i symulacji (zmiany w miejscu + bump())
  const [net, setNetState] = useState<Network>(initial.net);
  const netRef = useRef<Network>(initial.net);
  const [ver, bump] = useReducer((x: number) => x + 1, 0);
  const [packs, setPacksState] = useState<PackSet>(initial.packs);
  const packsRef = useRef(packs);
  packsRef.current = packs;

  const [tool, setTool] = useState<Tool>('select');
  const [linkStart, setLinkStart] = useState<{ dev: string; iface: string } | null>(null);
  const [portPick, setPortPick] = useState<{ dev: string; x: number; y: number } | null>(null);
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);
  const [wins, setWins] = useState<Win[]>([]);
  const [lastCmd, setLastCmd] = useState<Record<string, LastCmd>>({});

  const [events, setEvents] = useState<SimEvent[]>([]);
  const [outputs, setOutputs] = useState<OutputLine[]>([]);
  const [runLabels, setRunLabels] = useState<Record<number, string>>({});
  const [seqRun, setSeqRun] = useState<number | null>(null);
  const [mode, setMode] = useState<'sim' | 'realtime'>('sim');
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [filters, setFilters] = useState<Record<Protocol, boolean>>(
    () => Object.fromEntries(Object.keys(PROTO_COLORS).map((k) => [k, true])) as Record<Protocol, boolean>,
  );
  const [selEvent, setSelEvent] = useState<number | null>(null);
  const [sideTab, setSideTab] = useState<'dev' | 'tasks' | 'help'>('tasks');
  const sidePanelId = useId();
  /** okno wyboru interfejsów nowego urządzenia; `at` – miejsce upuszczenia na schemacie */
  const [newDev, setNewDev] = useState<{ type: DeviceType; at?: { x: number; y: number } } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  // szeroki ekran: okna urządzeń są wbudowane w panele układu; wąski – zostają nad schematem
  const [wide, setWide] = useState(true);
  const [done, setDone] = useState<Record<number, boolean>>(initial.done);
  const [toast, setToast] = useState('');
  const [compact, setCompact] = useState(false);
  const [armReset, setArmReset] = useState(false);
  const [packsOpen, setPacksOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [netOpen, setNetOpen] = useState(false);
  /** formularz nauczyciela „Opis i zadania” w panelu bocznym */
  const [lessonEdit, setLessonEdit] = useState(false);
  const [scenOpen, setScenOpen] = useState(false);
  const layout = useLayout(useShallow(({ side, bottom, list }) => ({ side, bottom, list })));
  const setLayout = useLayout((s) => s.setLayout);
  // motyw – kolor podpisów na mapie zależy od tego, czy obszar roboczy jest jasny, czy ciemny
  const darkTheme = resolveTheme(useSettings((s) => s.theme)) === 'dark';
  /** klasa koloru podpisu w punkcie schematu, gdy pod nim leży mapa */
  const ink = (x: number, y: number) => {
    const t = inkAt(net.backdrop, x, y, darkTheme);
    return t ? (t === 'dark' ? styles.inkDark : styles.inkLight) : '';
  };
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  const zoomAnchor = useRef<{ wx: number; wy: number; cx: number; cy: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pan = useRef<{ x: number; y: number; sl: number; st: number } | null>(null);
  const [panning, setPanning] = useState(false);
  const [selNote, setSelNote] = useState<string | null>(null);
  const [editNote, setEditNote] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  // zaznaczone urządzenia (prostokąt zaznaczenia, Ctrl+klik) i schowek topologii (Ctrl+C / Ctrl+V)
  const [sel, setSel] = useState<string[]>([]);
  const [selLink, setSelLink] = useState<string | null>(null);
  const [band, setBand] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const clipRef = useRef<Clip | null>(null);
  const pasteN = useRef(0);
  const ptrRef = useRef<{ x: number; y: number } | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const noteDrag = useRef<{
    id: string;
    h: Handle;
    sx: number;
    sy: number;
    o: { x: number; y: number; w: number; h: number };
    moved: boolean;
    dbl: boolean;
  } | null>(null);
  const lastNoteDown = useRef<{ id: string; t: number }>({ id: '', t: 0 });

  const phRef = useRef(0);
  const endRef = useRef(0);
  const playingRef = useRef(false);
  const modeRef = useRef(mode);
  const runCounter = useRef(1);
  const idRef = useRef(1);
  /** silnik na żywo: jeden obiekt Sim liczy ruch krok po kroku, razem z odtwarzaniem */
  const simRef = useRef<Sim | null>(null);
  /** ile zdarzeń i linii wyjścia silnika przekazano już do widoku */
  const takenRef = useRef({ ev: 0, out: 0 });
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const splitRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const packsBtnRef = useRef<HTMLDivElement>(null);
  const editBtnRef = useRef<HTMLDivElement>(null);
  const netBtnRef = useRef<HTMLDivElement>(null);
  const scenBtnRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);
  /** przeciągany punkt załamania kabla */
  const bendDrag = useRef<{ link: string; index: number; moved: boolean } | null>(null);
  const mapRef = useRef<HTMLInputElement>(null);

  modeRef.current = mode;
  playingRef.current = playing;

  const allNotes = notesOf(net);
  const W = round120(Math.max(MIN_W, ...net.devices.map((d) => d.x + GROW), ...allNotes.map((o) => noteBox(o).x + noteBox(o).w + GROW / 2)));
  const H = round120(Math.max(MIN_H, ...net.devices.map((d) => d.y + GROW), ...allNotes.map((o) => noteBox(o).y + noteBox(o).h + GROW / 2)));
  const sc = scenarioById(scenarioId);
  // scenariusz nauczyciela (z pliku albo z formularza „Opis i zadania”) zastępuje opis i zadania scenariusza
  const lesson = net.lesson;
  const tasks = useMemo(() => (lesson ? lessonTasks(lesson) : tasksOf(sc, variant)), [sc, variant, lesson]);
  const shown = useMemo(() => visibleScenarios(scenarios ?? EXTRA_SCENARIOS, scenario), [scenarios, scenario]);
  const activeProtos = protocolsFor(packs);
  const deviceTypes = devicesFor(packs);
  const profile = matchProfile(packs);

  const say = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((t) => (t === m ? '' : t)), 3500);
  }, []);

  const seek = (v: number) => {
    phRef.current = v;
    setPlayhead(v);
  };

  // okno urządzenia i pliki scenariuszy z paska pobierane w tle po starcie – pierwsze kliknięcie nie czeka na sieć
  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadDeviceWindow();
      for (const s of shown) fetchScenario(s.id).catch(() => {});
    }, 1500);
    return () => window.clearTimeout(t);
  }, [shown]);

  // ----- animacja -----
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let np = phRef.current + dt * speed * STEPS_PER_SEC;
      advance(np);
      if (np >= endRef.current && !simRef.current?.busy) {
        np = endRef.current;
        seek(np);
        setPlaying(false);
        return;
      }
      seek(np);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  // ----- zapis w przeglądarce -----
  useEffect(() => {
    if (!persist) return;
    const h = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORE + scenarioId, JSON.stringify({ net: netRef.current, done, packs, variant, sig: scenarioSig(scenarioId, variant) }));
      } catch {
        /* pamięć niedostępna */
      }
    }, 400);
    return () => window.clearTimeout(h);
  }, [ver, done, scenarioId, persist, packs, variant]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setCompact(el.clientWidth < 620));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = frameRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setWide(el.clientWidth > 940));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // zamykanie menu pakietów kliknięciem obok
  useEffect(() => {
    if (!packsOpen) return;
    const h = (e: PointerEvent) => {
      if (packsBtnRef.current && !packsBtnRef.current.contains(e.target as Node)) setPacksOpen(false);
    };
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, [packsOpen]);

  // zamykanie menu „Sieć” kliknięciem obok
  useEffect(() => {
    if (!netOpen) return;
    const h = (e: PointerEvent) => {
      if (netBtnRef.current && !netBtnRef.current.contains(e.target as Node)) setNetOpen(false);
    };
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, [netOpen]);

  // zamykanie menu „Edytuj” kliknięciem obok
  useEffect(() => {
    if (!editOpen) return;
    const h = (e: PointerEvent) => {
      if (editBtnRef.current && !editBtnRef.current.contains(e.target as Node)) setEditOpen(false);
    };
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, [editOpen]);

  // zamykanie menu „Scenariusze” kliknięciem obok
  useEffect(() => {
    if (!scenOpen) return;
    const h = (e: PointerEvent) => {
      if (scenBtnRef.current && !scenBtnRef.current.contains(e.target as Node)) setScenOpen(false);
    };
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, [scenOpen]);

  // ----- automatyczne sprawdzanie zadań -----
  useEffect(() => {
    if (playing || !tasksOn) return;
    const upd: Record<number, boolean> = {};
    tasks.forEach((t, i) => {
      if (t.check && !done[i]) {
        try {
          if (t.check({ net: netRef.current, events: events.filter((e) => e.t + 1 <= phRef.current + 1e-6) })) upd[i] = true;
        } catch {
          /* ignoruj */
        }
      }
    });
    if (Object.keys(upd).length) {
      setDone((d) => ({ ...d, ...upd }));
      say('✓ Zadanie wykonane!');
    }
  }, [ver, events, playing]); // eslint-disable-line react-hooks/exhaustive-deps

  // ----- symulacja na żywo -----
  // Silnik nie liczy całej wymiany z góry: kolejka zdarzeń jest wykonywana tylko do bieżącej chwili odtwarzania.
  // Dzięki temu odłączenie kabla, wyłączenie portu albo usunięcie urządzenia w trakcie pingu działa od razu.

  const liveSim = () => {
    let s = simRef.current;
    if (!s || s.net !== netRef.current) {
      s = new Sim(netRef.current, Math.ceil(endRef.current), 0, idRef);
      simRef.current = s;
      takenRef.current = { ev: 0, out: 0 };
    }
    s.packs = packsRef.current;
    return s;
  };

  /** przekazuje do widoku nowe zdarzenia i wyniki z silnika */
  const flush = () => {
    const s = simRef.current;
    if (!s) return false;
    const ev = s.events.slice(takenRef.current.ev);
    const out = s.outputs.slice(takenRef.current.out);
    takenRef.current = { ev: s.events.length, out: s.outputs.length };
    if (!ev.length && !out.length) return false;
    for (const e of ev) endRef.current = Math.max(endRef.current, e.t + (e.kind === 'hop' ? (e.dropped ? 1.8 : 1) : 1));
    for (const o of out) endRef.current = Math.max(endRef.current, o.t);
    if (ev.length) setEvents((x) => x.concat(ev));
    if (out.length) setOutputs((x) => x.concat(out));
    return true;
  };

  /** liczy ruch do chwili `t`; gdy nic nie jest w drodze, przeskakuje puste liczniki czasu */
  const advance = (t: number) => {
    const s = simRef.current;
    if (!s) return;
    s.packs = packsRef.current;
    s.runUntil(t);
    flush();
    // nic widocznego przed nami – wykonaj następne działanie z kolejki (np. retransmisję po RTO albo pusty licznik ARP)
    let guard = 0;
    while (t >= endRef.current && s.busy && guard++ < 200) {
      s.step();
      if (flush()) break;
    }
  };

  /** liczy wszystko, co zostało w kolejce (tryb „Czas rzeczywisty”, przycisk „Na koniec”) */
  const finish = () => {
    const s = simRef.current;
    if (!s) return;
    s.runAll();
    flush();
  };

  const runSim = (label: string, jobs: Job[]) => {
    const s = liveSim();
    // nowe polecenie startuje „teraz”: w bieżącej chwili odtwarzania, ale nie wcześniej niż zegar silnika
    const now = Math.max(Math.ceil(phRef.current - 1e-9), Math.ceil(s.t - 1e-9));
    if (phRef.current < now) seek(now);
    s.setNow(now);
    const run = runCounter.current++;
    s.run = run;
    jobs.forEach((j) => j(s));
    setRunLabels((r) => ({ ...r, [run]: label }));
    setSeqRun(run);
    if (modeRef.current === 'realtime') {
      finish();
      seek(endRef.current);
      setPlaying(false);
    } else {
      advance(now);
      setPlaying(true);
    }
    return now;
  };

  /** Zmiana połączeń: routery z RIP/OSPF od razu wymieniają informacje (w prawdziwej sieci – po upływie liczników czasu). */
  const topologyChanged = () => {
    if (!packsRef.current.routing) return;
    if (!netRef.current.devices.some((x) => x.type === 'router' && (x.rip || x.ospf))) return;
    runSim('Zmiana połączeń – aktualizacja routingu dynamicznego', [(s) => s.startRouting()]);
  };

  /** `file` – zapis pliku z edytora (nano): `line` to wtedy ścieżka pliku */
  const exec = (devId: string, line: string, source: 'gui' | 'cli', file?: { text: string; root: boolean }): CliResult | null => {
    const d = getDev(netRef.current, devId);
    if (!d) return null;
    const jobs: Job[] = [];
    const act: CliActions = {
      ping: (x, h, n, v) => jobs.push((s) => s.startPing(x, h, n, v)),
      trace: (x, h, v) => jobs.push((s) => s.startTrace(x, h, v)),
      dhcp: (x) => jobs.push((s) => s.startDhcp(x)),
      autoconf: (x) => jobs.push((s) => s.startAutoconf(x)),
      dot1x: (x, u, pw) => jobs.push((s) => s.startDot1x(x, u, pw)),
      dot1xOff: (x) => jobs.push((s) => s.stopDot1x(x)),
      lookup: (x, n, t) => jobs.push((s) => s.startLookup(x, n, t)),
      http: (x, h, p, sec, v) => jobs.push((s) => startHttp(s, x, h, p, sec, v)),
      ftp: (x, h, op, v) => jobs.push((s) => startFtp(s, x, h, op, v)),
      mailSend: (x, to, subj) => jobs.push((s) => startMailSend(s, x, to, subj, `Wiadomość wysłana z komputera ${x.name}.`)),
      mailCheck: (x) => jobs.push((s) => startMailCheck(s, x)),
      ntp: (x, h) => jobs.push((s) => s.startNtp(x, h)),
      print: (x, h, doc, v) => jobs.push((s) => startPrint(s, x, h, doc, v)),
      tcpSend: (x, h, port, size, v) => jobs.push((s) => s.startTcpSend(x, h, port, size, v)),
      udpSend: (x, h, port, size, v) => jobs.push((s) => s.startUdpSend(x, h, port, size, v)),
      routing: (x) => jobs.push((s) => s.startRouting(x)),
    };
    const pr = prompt(d);
    // okno wysyła polecenie symulatora – w terminalu i stopce okna pokazujemy jego odpowiednik w składni systemu
    const osLine = source === 'gui' ? osEquivalent(d, line) : null;
    // polecenie z terminala: w trybie Windows / Linux obowiązuje składnia systemu
    const r = file
      ? saveFile(netRef.current, d, line, file.text, file.root, act, packsRef.current)
      : runCommand(netRef.current, d, line, act, packsRef.current, source === 'cli');
    if (source === 'gui') setLastCmd((m) => ({ ...m, [devId]: { line, res: r, os: osLine } }));
    if (r.clear) {
      setOutputs((o) => o.filter((x) => x.dev !== devId || x.t > phRef.current));
      return r;
    }
    const base = jobs.length ? Math.max(Math.ceil(phRef.current - 1e-9), Math.ceil((simRef.current?.t ?? 0) - 1e-9)) : phRef.current;
    const lines: OutputLine[] = [
      {
        t: base,
        dev: devId,
        text: file
          ? `${pr} # zapis z edytora: ${line}`
          : source !== 'gui'
            ? `${pr} ${line}`
            : osLine === null
              ? `${pr} ${line}    # z okna`
              : osLine
                ? `${pr} ${osLine}    # z okna`
                : `${pr} # z okna – czynność bez odpowiednika w wierszu poleceń`,
        kind: 'cmd',
      },
      ...r.lines.map((l) => ({ t: base, dev: devId, text: l.text, kind: l.kind })),
    ];
    setOutputs((o) => o.concat(lines));
    if (jobs.length) runSim(`${d.name}: ${line}`, jobs);
    bump();
    return r;
  };

  const clearEvents = () => {
    simRef.current = null;
    setEvents([]);
    setOutputs((o) => o.map((x) => ({ ...x, t: 0 })));
    setRunLabels({});
    setSeqRun(null);
    setSelEvent(null);
    setPlaying(false);
    endRef.current = 0;
    seek(0);
  };

  /** `fresh` – zbuduj od nowa (Reset, zmiana wariantu); `v` – wariant stanu początkowego */
  const loadScenario = (id: string, isFresh: boolean, v?: string) => {
    const s: Saved = isFresh ? fresh(id, v) : load(id, persist);
    netRef.current = s.net;
    setNetState(s.net);
    setVariant(s.variant);
    setSelNote(null);
    setEditNote(null);
    setDraft(null);
    setDone(s.done);
    setPacksState(s.packs);
    setScenarioId(id);
    setWins([]);
    setOutputs([]);
    clearEvents();
    setSideTab('tasks');
    setLessonEdit(false);
    setPickStart(!isFresh && !s.restored && pickableVariants(id, allowedVariants).length > 1);
    bump();
  };

  /** inny scenariusz: najpierw wczytanie jego pliku (import()), potem budowa sieci */
  const openScenario = (id: string, isFresh: boolean) => {
    fetchScenario(id).then(
      () => loadScenario(id, isFresh),
      () => say('Nie udało się wczytać scenariusza. Sprawdź połączenie z internetem i spróbuj jeszcze raz.'),
    );
  };

  const setPacks = (next: PackSet, msg?: string) => {
    setPacksState(next);
    if (msg) say(msg);
  };

  const togglePack = (id: PackId) => {
    const on = !packs[id];
    const next = on ? withDeps({ ...packs, [id]: true }) : without(packs, id);
    const changed = PACKS.filter((p) => next[p.id] !== packs[p.id] && p.id !== id).map((p) => p.name);
    setPacks(next, changed.length ? `${on ? 'Włączono także' : 'Wyłączono także'}: ${changed.join(', ')}.` : undefined);
  };

  // ----- edycja topologii -----
  const toSvg = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = svg.getScreenCTM();
    const r = m ? pt.matrixTransform(m.inverse()) : pt;
    return { x: r.x, y: r.y };
  };

  /** Środek widocznego fragmentu obszaru roboczego (w jednostkach schematu). */
  const viewCenter = () => {
    const sc2 = scrollRef.current;
    if (!sc2) return { x: W / 2, y: H / 2, w: 800, h: 500 };
    const z = zoomRef.current;
    return { x: (sc2.scrollLeft + sc2.clientWidth / 2) / z, y: (sc2.scrollTop + sc2.clientHeight / 2) / z, w: sc2.clientWidth / z, h: sc2.clientHeight / z };
  };

  /** Ustawia widok tak, by cała sieć była widoczna (zmniejsza tylko wtedy, gdy trzeba – albo zawsze przy fitZoom). */
  const fitView = (fitZoom: boolean) => {
    const sc2 = scrollRef.current;
    const n = netRef.current;
    if (!sc2 || !sc2.clientWidth) return;
    const boxes = [
      ...n.devices.map((d) => ({ x: d.x - 110, y: d.y - 80, w: 220, h: 190 })),
      ...notesOf(n).map((o) => {
        const b = noteBox(o);
        return { x: b.x - 30, y: b.y - 30, w: b.w + 60, h: b.h + 60 };
      }),
    ];
    if (!boxes.length) {
      zoomAnchor.current = { wx: W / 2, wy: H / 2, cx: sc2.clientWidth / 2, cy: sc2.clientHeight / 2 };
      if (zoomRef.current !== 1) setZoom(1);
      else applyAnchor();
      return;
    }
    const bx = Math.min(...boxes.map((b) => b.x));
    const by = Math.min(...boxes.map((b) => b.y));
    const bw = Math.max(...boxes.map((b) => b.x + b.w)) - bx;
    const bh = Math.max(...boxes.map((b) => b.y + b.h)) - by;
    const fz = Math.min(sc2.clientWidth / bw, sc2.clientHeight / bh);
    const z = Math.max(ZMIN, Math.min(fitZoom ? Math.min(fz, 1.4) : Math.min(fz, 1), ZMAX));
    zoomAnchor.current = { wx: bx + bw / 2, wy: by + bh / 2, cx: sc2.clientWidth / 2, cy: sc2.clientHeight / 2 };
    if (Math.abs(z - zoomRef.current) > 1e-3) setZoom(z);
    else applyAnchor();
  };

  const applyAnchor = () => {
    const a = zoomAnchor.current;
    const sc2 = scrollRef.current;
    if (!a || !sc2) return;
    zoomAnchor.current = null;
    sc2.scrollLeft = a.wx * zoomRef.current - a.cx;
    sc2.scrollTop = a.wy * zoomRef.current - a.cy;
  };

  const zoomTo = (z: number, at?: { clientX: number; clientY: number }) => {
    const sc2 = scrollRef.current;
    if (!sc2) return;
    const nz = Math.max(ZMIN, Math.min(ZMAX, Math.round(z * 100) / 100));
    const r = sc2.getBoundingClientRect();
    const cx = at ? at.clientX - r.left : sc2.clientWidth / 2;
    const cy = at ? at.clientY - r.top : sc2.clientHeight / 2;
    zoomAnchor.current = { wx: (sc2.scrollLeft + cx) / zoomRef.current, wy: (sc2.scrollTop + cy) / zoomRef.current, cx, cy };
    setZoom(nz);
  };

  useLayoutEffect(applyAnchor, [zoom]);

  // wyśrodkowanie widoku po wczytaniu scenariusza
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => fitView(false));
    return () => cancelAnimationFrame(id);
  }, [scenarioId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ctrl/⌘ + kółko = powiększenie wokół kursora (zwykłe kółko przewija)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const h = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomTo(zoomRef.current * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e);
    };
    el.addEventListener('wheel', h, { passive: false });
    return () => el.removeEventListener('wheel', h);
  }, []);

  const placeDevice = (type: DeviceType, at?: { x: number; y: number }, layout?: PortLayout) => {
    const n = netRef.current;
    let x = at?.x ?? W / 2;
    let y = at?.y ?? H / 2;
    if (!at) {
      const v = viewCenter();
      const rx = Math.max(60, Math.min(260, v.w / 2 - 80));
      const ry = Math.max(50, Math.min(180, v.h / 2 - 80));
      for (let i = 0; i < 40; i++) {
        x = v.x + (Math.random() * 2 - 1) * rx;
        y = v.y + (Math.random() * 2 - 1) * ry;
        if (n.devices.every((d) => Math.hypot(d.x - x, d.y - y) > 110)) break;
      }
    }
    const d = createDevice(n, type, Math.round(Math.max(40, x)), Math.round(Math.max(36, y)), undefined, layout);
    say(`Dodano ${TYPE_LABEL[type].toLowerCase()} ${d.name}. Połącz go narzędziem „Kabel”.`);
    bump();
  };

  /** mapa (plan budynku) pod schematem – dopasowana do obszaru roboczego */
  const loadMap = (f: File) => {
    readBackdrop(f, W, H)
      .then((b) => {
        netRef.current.backdrop = b;
        say('Wczytano mapę. Ustaw na niej urządzenia, a kable poprowadź punktami załamania (dwuklik na kablu).');
        bump();
      })
      .catch((err: Error) => say(`Mapa: ${err.message}`));
  };

  const openWin = (id: string) => {
    const d = getDev(netRef.current, id);
    if (!d) return;
    setWins((ws) => {
      const z = topZ(ws) + 1;
      const ex = ws.find((w) => w.id === id);
      if (ex) return ws.map((w) => (w.id === id ? { ...w, z } : w));
      const n = ws.length;
      const tabs = tabsFor(d, packsRef.current);
      const tab = tabs[0];
      return [...ws, { id, x: 24 + (n % 5) * 30, y: 18 + (n % 5) * 28, z, tab }];
    });
    setSideTab('dev');
  };

  const onDevDown = (e: React.PointerEvent, id: string) => {
    if (tool === 'text' || tool === 'zone') return; // narzędzia opisu działają także nad urządzeniami
    e.stopPropagation();
    setSelNote(null);
    setSelLink(null);
    const d = getDev(net, id)!;
    if (tool === 'delete') {
      removeDevice(net, id);
      setWins((ws) => ws.filter((w) => w.id !== id));
      say(`Usunięto ${d.name}.`);
      topologyChanged();
      bump();
      return;
    }
    if (tool === 'link') {
      if (linkStart?.dev === id) {
        setLinkStart(null);
        setPortPick(null);
        return;
      }
      const r = wrapRef.current!.getBoundingClientRect();
      setPortPick({ dev: id, x: e.clientX - r.left, y: e.clientY - r.top });
      return;
    }
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
      return;
    }
    if (!sel.includes(id)) setSel([id]); // kliknięte urządzenie jest zaznaczone – Delete je usuwa
    const p = toSvg(e);
    drag.current = { id, dx: p.x - d.x, dy: p.y - d.y, moved: false };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const onSvgMove = (e: React.PointerEvent) => {
    const sc2 = scrollRef.current;
    if (pan.current && sc2) {
      sc2.scrollLeft = pan.current.sl - (e.clientX - pan.current.x);
      sc2.scrollTop = pan.current.st - (e.clientY - pan.current.y);
      return;
    }
    const p = toSvg(e);
    ptrRef.current = p;
    if (band) {
      setBand({ ...band, x1: p.x, y1: p.y });
      return;
    }
    if (tool === 'link' && linkStart) setMouse(p);
    const bd = bendDrag.current;
    if (bd) {
      const pt = netRef.current.links.find((l) => l.id === bd.link)?.bends?.[bd.index];
      if (!pt) return;
      const nx = Math.min(W + GROW, Math.max(0, snap(p.x)));
      const ny = Math.min(H + GROW, Math.max(0, snap(p.y)));
      if (nx !== pt.x || ny !== pt.y) {
        bd.moved = true;
        pt.x = nx;
        pt.y = ny;
        bump();
      }
      return;
    }
    if (draft) {
      setDraft({ ...draft, x1: p.x, y1: p.y });
      return;
    }
    const nd = noteDrag.current;
    if (nd) {
      const o = notesOf(netRef.current).find((x) => x.id === nd.id);
      if (!o) return;
      const dx = p.x - nd.sx;
      const dy = p.y - nd.sy;
      if (!nd.moved && Math.hypot(dx, dy) < 3) return;
      nd.moved = true;
      if (nd.h === 'move') {
        o.x = Math.max(0, snap(nd.o.x + dx));
        o.y = Math.max(0, snap(nd.o.y + dy));
      } else {
        let { x, y, w, h } = nd.o;
        const MIN = 60;
        if (nd.h.includes('w')) {
          const nx = Math.min(x + w - MIN, snap(x + dx));
          w += x - nx;
          x = nx;
        } else w = Math.max(MIN, snap(w + dx));
        if (nd.h.includes('n')) {
          const ny = Math.min(y + h - MIN, snap(y + dy));
          h += y - ny;
          y = ny;
        } else h = Math.max(MIN, snap(h + dy));
        Object.assign(o, { x: Math.max(0, x), y: Math.max(0, y), w, h });
      }
      bump();
      return;
    }
    const dr = drag.current;
    if (!dr) return;
    const d = getDev(net, dr.id);
    if (!d) return;
    if (sc2) {
      // przeciąganie przy krawędzi przewija obszar roboczy
      const r = sc2.getBoundingClientRect();
      const edge = 36;
      const dx = e.clientX < r.left + edge ? -14 : e.clientX > r.right - edge ? 14 : 0;
      const dy = e.clientY < r.top + edge ? -14 : e.clientY > r.bottom - edge ? 14 : 0;
      if (dx || dy) {
        sc2.scrollLeft += dx;
        sc2.scrollTop += dy;
      }
    }
    const nx = Math.min(W + GROW, Math.max(40, p.x - dr.dx));
    const ny = Math.min(H + GROW, Math.max(36, p.y - dr.dy));
    if (Math.hypot(nx - d.x, ny - d.y) > 2 || dr.moved) {
      dr.moved = true;
      // zaznaczona grupa przesuwa się razem z chwyconym urządzeniem
      const mx = Math.round(nx) - d.x;
      const my = Math.round(ny) - d.y;
      const group = sel.includes(d.id) ? net.devices.filter((x) => sel.includes(x.id)) : [d];
      for (const o of group) {
        o.x = Math.min(W + GROW, Math.max(40, o.x + mx));
        o.y = Math.min(H + GROW, Math.max(36, o.y + my));
      }
      // kabel między dwoma przesuwanymi urządzeniami jedzie razem z nimi; inne zostają na swojej trasie
      if (group.length > 1) {
        const ids = new Set(group.map((x) => x.id));
        for (const l of net.links) if (l.bends && ids.has(l.a.dev) && ids.has(l.b.dev)) for (const b of l.bends) Object.assign(b, { x: b.x + mx, y: b.y + my });
      }
      bump();
    }
  };

  const onSvgUp = () => {
    if (bendDrag.current) {
      bendDrag.current = null;
      return;
    }
    if (band) {
      const [x0, x1] = [Math.min(band.x0, band.x1), Math.max(band.x0, band.x1)];
      const [y0, y1] = [Math.min(band.y0, band.y1), Math.max(band.y0, band.y1)];
      const ids = netRef.current.devices.filter((d) => d.x >= x0 && d.x <= x1 && d.y >= y0 && d.y <= y1).map((d) => d.id);
      setBand(null);
      setSel(ids);
      if (ids.length) say(`Zaznaczono: ${ids.length}. Ctrl+C kopiuje, Delete usuwa, przeciągnij, aby przesunąć.`);
      return;
    }
    if (pan.current) {
      pan.current = null;
      setPanning(false);
      return;
    }
    if (draft) {
      const n = netRef.current;
      const x = snap(Math.min(draft.x0, draft.x1));
      const y = snap(Math.min(draft.y0, draft.y1));
      const w = snap(Math.abs(draft.x1 - draft.x0));
      const h = snap(Math.abs(draft.y1 - draft.y0));
      const o = w >= 48 && h >= 48 ? newNote(n, 'zone', x, y, { w, h }) : newNote(n, 'zone', snap(draft.x0 - 180), snap(draft.y0 - 120));
      setDraft(null);
      setTool('select');
      setSelNote(o.id);
      setEditNote(o.id);
      bump();
      return;
    }
    const nd = noteDrag.current;
    if (nd) {
      noteDrag.current = null;
      if (!nd.moved && nd.dbl) setEditNote(nd.id);
      return;
    }
    const dr = drag.current;
    drag.current = null;
    if (dr && !dr.moved) openWin(dr.id);
  };

  const onBgDown = (e: React.PointerEvent) => {
    if (portPick) setPortPick(null);
    else if (tool === 'link') setLinkStart(null);
    if (editNote) return; // kliknięcie obok kończy edycję (blur)
    if (e.button === 0 && (tool === 'text' || tool === 'zone')) {
      e.preventDefault();
      const p = toSvg(e);
      svgRef.current?.setPointerCapture(e.pointerId);
      if (tool === 'zone') {
        setDraft({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
        return;
      }
      const o = newNote(netRef.current, 'text', snap(p.x), snap(p.y - 10));
      setTool('select');
      setSelNote(o.id);
      setEditNote(o.id);
      bump();
      return;
    }
    if (e.button === 0) setSelNote(null);
    // prostokąt zaznaczenia: narzędzie Zaznacz albo Shift + przeciągnięcie w narzędziu Wskaż
    if (e.button === 0 && (tool === 'area' || (tool === 'select' && e.shiftKey))) {
      e.preventDefault();
      const p = toSvg(e);
      setBand({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
      svgRef.current?.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button === 0) {
      setSel([]);
      setSelLink(null);
    }
    const sc2 = scrollRef.current;
    // przesuwanie widoku: lewy przycisk na tle (narzędzie Wskaż) albo środkowy przycisk zawsze
    if (sc2 && ((tool === 'select' && e.button === 0) || e.button === 1)) {
      e.preventDefault();
      pan.current = { x: e.clientX, y: e.clientY, sl: sc2.scrollLeft, st: sc2.scrollTop };
      setPanning(true);
      svgRef.current?.setPointerCapture(e.pointerId);
    }
  };

  const onNoteDown = (e: React.PointerEvent, id: string, h: Handle) => {
    if (tool !== 'select' && tool !== 'delete') return; // przekaż dalej (np. rysowanie obszaru w obszarze)
    if (e.button !== 0) return;
    e.stopPropagation();
    const n = netRef.current;
    if (tool === 'delete') {
      n.notes = notesOf(n).filter((o) => o.id !== id);
      setSelNote(null);
      say('Usunięto opis.');
      bump();
      return;
    }
    const o = notesOf(n).find((x) => x.id === id);
    if (!o) return;
    const p = toSvg(e);
    const now = performance.now();
    const dbl = lastNoteDown.current.id === id && now - lastNoteDown.current.t < 400;
    lastNoteDown.current = { id, t: now };
    setSelNote(id);
    setSel([]);
    setSelLink(null);
    noteDrag.current = { id, h, sx: p.x, sy: p.y, o: { x: o.x, y: o.y, w: o.w, h: o.h }, moved: false, dbl };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const updateNote = (id: string, patch: Partial<Note>) => {
    const o = notesOf(netRef.current).find((x) => x.id === id);
    if (!o) return;
    Object.assign(o, patch);
    bump();
  };

  const deleteNote = (id: string) => {
    netRef.current.notes = notesOf(netRef.current).filter((o) => o.id !== id);
    setSelNote(null);
    setEditNote(null);
    bump();
  };

  const orderNote = (id: string, where: 'front' | 'back') => {
    const list = notesOf(netRef.current);
    const o = list.find((x) => x.id === id);
    if (!o) return;
    const rest = list.filter((x) => x !== o);
    netRef.current.notes = where === 'front' ? [...rest, o] : [o, ...rest];
    bump();
  };

  const finishEdit = (id: string, text: string | null) => {
    setEditNote(null);
    const o = notesOf(netRef.current).find((x) => x.id === id);
    if (!o || text === null) return;
    const t = o.kind === 'zone' ? text.trim() : text.replace(/\s+$/, '');
    if (!t && o.kind === 'text') return deleteNote(id);
    o.text = t || o.text;
    bump();
  };

  // Delete / Enter dla zaznaczonego opisu
  useEffect(() => {
    if (!selNote || editNote) return;
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable)) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteNote(selNote);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        setEditNote(selNote);
      } else if (e.key === 'Escape') setSelNote(null);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [selNote, editNote]);

  const pickPort = (devId: string, iface: string) => {
    const d = getDev(netRef.current, devId);
    if (!d) return;
    const chosen = iface || d.ifaces.find((i) => !isVirtual(i) && !linkAt(netRef.current, devId, i.name))?.name || '';
    setPortPick(null);
    if (!chosen) {
      say(`${d.name}: wszystkie porty są zajęte.`);
      return;
    }
    if (!linkStart) {
      setLinkStart({ dev: devId, iface: chosen });
      return;
    }
    const r = connect(netRef.current, linkStart.dev, devId, linkStart.iface, chosen);
    if (typeof r === 'string') say(r);
    else {
      say(`Połączono ${getDev(netRef.current, r.a.dev)!.name} ${shortIfName(r.a.iface)} ↔ ${getDev(netRef.current, r.b.dev)!.name} ${shortIfName(r.b.iface)}.`);
      topologyChanged();
    }
    setLinkStart(null);
    bump();
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setLinkStart(null);
      setPortPick(null);
      setPacksOpen(false);
      setTool('select');
      setSel([]);
      setSelLink(null);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const clearTables = () => {
    for (const d of netRef.current.devices) {
      d.arp = [];
      d.nd = [];
      d.macTable = [];
      d.dnsCache = [];
    }
    say('Wyczyszczono tablice ARP, sąsiadów, MAC i pamięć DNS we wszystkich urządzeniach.');
    bump();
  };

  /** Menu Sieć → Zapisz do pliku: sieć, pakiety i (jeśli jest) scenariusz nauczyciela. */
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(netFile(netRef.current, packs), null, 2)], { type: 'application/json' });
    const name = lesson
      ? lesson.title
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, '-')
          .replace(/^-|-$/g, '') || 'scenariusz'
      : `siec-${scenarioId}`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${name}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  /** wstawia sieć (z pliku albo ze stanu początkowego scenariusza nauczyciela) w miejsce bieżącej */
  const putNet = (n: Network) => {
    netRef.current = n;
    setNetState(n);
    setSelNote(null);
    setEditNote(null);
    setSel([]);
    setSelLink(null);
    setDone({});
    setWins([]);
    setLessonEdit(false);
    clearEvents();
    setSideTab('tasks');
    bump();
  };

  const importJson = (f: File) => {
    f.text().then((txt) => {
      try {
        const r = readNetFile(txt);
        if (r.lesson) r.net.lesson = r.lesson;
        if (r.packs) setPacksState(withDeps({ ...packs, ...r.packs }));
        putNet(r.net);
        say(
          (r.lesson ? `Wczytano scenariusz „${r.lesson.title}” (${r.lesson.tasks.length} zad.).` : 'Wczytano sieć z pliku.') +
            (r.warnings.length ? ` Uwaga: ${r.warnings.join('; ')}.` : ''),
        );
      } catch (e) {
        say(`Nie można wczytać pliku: ${e instanceof Error ? e.message : 'nieznany błąd'}.`);
      }
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  /** Reset: scenariusz nauczyciela wraca do swojego stanu początkowego, wbudowany scenariusz buduje się od nowa */
  const resetNet = () => {
    const l = netRef.current.lesson;
    if (l?.start) {
      const n = clone(l.start);
      n.lesson = l;
      putNet(n);
      say('Przywrócono stan początkowy scenariusza.');
    } else loadScenario(scenarioId, true, variant);
  };

  /** Zapis formularza „Opis i zadania”: obecna sieć staje się stanem początkowym (Reset) */
  const saveLesson = (l: Omit<Lesson, 'start'> | null) => {
    const n = netRef.current;
    if (l) {
      const start = clone(n);
      delete start.lesson;
      n.lesson = { ...l, start };
    } else delete n.lesson;
    setDone({});
    setLessonEdit(false);
    say(l ? 'Zapisano opis i zadania. Zapisz sieć do pliku, aby przekazać ją uczniom.' : 'Usunięto opis i zadania.');
    bump();
  };

  // ----- podziałki -----
  const startSplit = (kind: 'side' | 'bottom' | 'list') => (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const fr = frameRef.current!.getBoundingClientRect();
    const sp = splitRef.current?.getBoundingClientRect();
    el.onpointermove = (ev) => {
      setLayout((l) => {
        if (kind === 'side') return { ...l, side: Math.round(Math.min(fr.width * 0.55, Math.max(260, fr.right - ev.clientX))) };
        if (kind === 'bottom') return { ...l, bottom: Math.round(Math.min(fr.height * 0.65, Math.max(150, fr.bottom - ev.clientY))) };
        if (!sp) return l;
        return { ...l, list: Math.min(0.8, Math.max(0.25, (ev.clientX - sp.left) / sp.width)) };
      });
    };
    el.onpointerup = () => {
      el.onpointermove = null;
      el.onpointerup = null;
    };
  };

  // ----- dane widoku -----
  const chipProtos = useMemo(
    () => [...activeProtos, ...(Object.keys(PROTO_COLORS) as Protocol[]).filter((p) => !activeProtos.includes(p) && events.some((e) => e.protocol === p))],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events, activeProtos.join()],
  );
  // filtr warstwowy: odznaczenie TCP albo UDP ukrywa też aplikacje, które nimi jadą (np. HTTP, DNS)
  const visible = useMemo(
    () =>
      events.filter((e) => {
        const tr = transportOf(e.frame);
        return filters[e.protocol] && (!tr || filters[tr]);
      }),
    [events, filters],
  );
  const started = useMemo(() => visible.filter((e) => e.t <= playhead + 1e-6), [visible, Math.floor(playhead * 4)]); // eslint-disable-line react-hooks/exhaustive-deps
  const moving = visible.filter((e) => e.kind === 'hop' && e.t <= playhead && playhead < e.t + 1);
  const drops = visible.filter(
    (e) => e.dropped && ((e.kind === 'hop' && playhead >= e.t + 1 && playhead < e.t + 1.8) || (e.kind === 'drop' && playhead >= e.t && playhead < e.t + 1)),
  );
  const hotLinks = new Map<string, string>();
  moving.forEach((e) => e.linkId && hotLinks.set(e.linkId, PROTO_COLORS[e.protocol]));
  const runs = Object.keys(runLabels)
    .map(Number)
    .sort((a, b) => a - b);
  const seqEvents = visible.filter((e) => e.run === (seqRun ?? runs[runs.length - 1]));
  const endT = endRef.current;

  useEffect(() => {
    const el = listRef.current;
    if (el && playing) el.scrollTop = el.scrollHeight;
  }, [started.length, playing]);

  const selectEvent = (e: SimEvent) => {
    setSelEvent(e.id);
    setPlaying(false);
    setSeqRun(e.run);
    if (modeRef.current === 'sim') seek(e.kind === 'hop' ? e.t + 0.5 : e.t + 0.3);
  };

  const togglePlay = () => {
    if (playing) setPlaying(false);
    else {
      if (phRef.current >= endRef.current && !simRef.current?.busy) seek(0);
      setPlaying(true);
    }
  };
  const step = (dir: 1 | -1) => {
    setPlaying(false);
    const v = dir > 0 ? Math.floor(phRef.current + 1e-6) + 1 : Math.ceil(phRef.current - 1e-6) - 1;
    if (dir > 0) advance(v);
    seek(Math.max(0, Math.min(Math.max(endRef.current, simRef.current?.busy ? v : 0), v)));
  };
  const toEnd = () => {
    setPlaying(false);
    finish();
    seek(endRef.current);
  };

  const termLines = (id: string) => outputs.filter((o) => o.dev === id && o.t <= playhead + 1e-6);
  const pos = (id: string) => {
    const d = getDev(net, id);
    return d ? { x: d.x, y: d.y } : null;
  };
  const doneCount = tasks.filter((_, i) => done[i]).length;
  // zadania: włączone właściwością showTasks albo przez scenariusz-ćwiczenie (exercise: true)
  const tasksOn = showTasks || !!sc.exercise || !!lesson;
  // warianty w polu „Stan początkowy” – właściwość `variants` może ukryć np. klucz dla prowadzącego (bieżący zostaje widoczny)
  const shownVariants = pickableVariants(scenarioId, allowedVariants, variant);
  const frameStyle = {
    '--sim-h': `${height}px`,
    '--side-w': `${layout.side}px`,
    '--bottom-h': `${layout.bottom}px`,
  } as React.CSSProperties;

  const docked = wide;
  const labDock = docked;
  const activeWin = wins.reduce<Win | null>((a, w) => (!a || w.z > a.z ? w : a), null);
  const infoTab = sideTab === 'help' ? 'help' : 'tasks';
  const infoTabs = [
    ['tasks', tasksOn ? `Zadania${tasks.length ? ` ${doneCount}/${tasks.length}` : ''}` : 'Scenariusz'],
    ['help', 'Pomoc'],
  ] as const;
  const closeSettings = () => setSettingsOpen(false);
  const closeShare = () => setShareOpen(false);
  const closePaste = () => setPasteOpen(false);

  // ----- schowek topologii -----
  const copySel = () => {
    const clip = copyDevices(netRef.current, sel);
    if (!clip) return say('Najpierw zaznacz urządzenia: narzędzie „Zaznacz” albo Ctrl+klik.');
    clipRef.current = clip;
    pasteN.current = 0;
    const k = clip.links.length;
    say(`Skopiowano: ${clip.devices.map((d) => d.name).join(', ')}${k ? ` (kable: ${k})` : ''}. Ctrl+V wkleja kopię.`);
  };
  const askPaste = () => {
    if (!clipRef.current) return say('Schowek jest pusty. Zaznacz urządzenia i naciśnij Ctrl+C.');
    setPasteOpen(true);
  };
  const doPaste = (keep: KeepConfig) => {
    const clip = clipRef.current;
    setPasteOpen(false);
    if (!clip) return;
    // kopia trafia pod wskaźnik myszy; bez niego – obok oryginału, każda kolejna trochę dalej
    const minX = Math.min(...clip.devices.map((d) => d.x));
    const minY = Math.min(...clip.devices.map((d) => d.y));
    const p = ptrRef.current;
    pasteN.current++;
    const [dx, dy] = p ? [p.x - minX, p.y - minY] : [60 * pasteN.current, 60 * pasteN.current];
    const added = pasteClip(netRef.current, clip, keep, dx, dy);
    setSel(added.map((d) => d.id));
    say(`Wklejono: ${added.map((d) => d.name).join(', ')}.`);
    topologyChanged();
    bump();
  };
  const deleteLink = (id: string) => {
    const n = netRef.current;
    const l = n.links.find((x) => x.id === id);
    n.links = n.links.filter((x) => x.id !== id);
    setSelLink(null);
    if (l) say(`Usunięto kabel ${getDev(n, l.a.dev)?.name ?? '?'} ${shortIfName(l.a.iface)} ↔ ${getDev(n, l.b.dev)?.name ?? '?'} ${shortIfName(l.b.iface)}.`);
    topologyChanged();
    bump();
  };
  const deleteSel = () => {
    const n = netRef.current;
    const names = n.devices.filter((d) => sel.includes(d.id)).map((d) => d.name);
    sel.forEach((id) => removeDevice(n, id));
    setWins((ws) => ws.filter((w) => !sel.includes(w.id)));
    setSel([]);
    say(`Usunięto: ${names.join(', ')}.`);
    topologyChanged();
    bump();
  };

  // Ctrl+C, Ctrl+V, Ctrl+A i Delete na schemacie (nie w polach tekstowych ani w terminalu)
  useEffect(() => {
    if (pasteOpen || editNote) return;
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable)) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (ctrl && key === 'c') {
        if (!sel.length || window.getSelection()?.toString()) return; // zaznaczony tekst kopiuje przeglądarka
        e.preventDefault();
        copySel();
      } else if (ctrl && key === 'v' && clipRef.current) {
        e.preventDefault();
        askPaste();
      } else if (ctrl && key === 'a') {
        e.preventDefault();
        setSel(netRef.current.devices.map((d) => d.id));
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !selNote && (sel.length || selLink)) {
        // tylko gdy fokus jest na schemacie – Backspace w oknie urządzenia nie może usunąć urządzenia
        if (t && t !== document.body && !wrapRef.current?.contains(t)) return;
        e.preventDefault();
        if (selLink) deleteLink(selLink);
        else deleteSel();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const closeNewDev = () => setNewDev(null);
  const focusWin = (id: string) => {
    setWins((ws) => ws.map((x) => (x.id === id ? { ...x, z: topZ(ws) + 1 } : x)));
  };
  const closeWin = (id: string) => setWins((ws) => ws.filter((x) => x.id !== id));
  // okna urządzeń: element do pływania nad schematem i do wbudowania w panel boczny
  const winViews = wins.flatMap((w) => {
    const d = getDev(net, w.id);
    if (!d) return [];
    const view = (dock: boolean) => (
      <Suspense key={w.id} fallback={null}>
        <DeviceWindow
          key={w.id}
          net={net}
          dev={d}
          win={w}
          packs={packs}
          compact={compact}
          docked={dock}
          lines={termLines(w.id)}
          last={lastCmd[w.id]}
          exec={(l, src) => exec(w.id, l, src)}
          saveFile={(path, text, root) => exec(w.id, path, 'cli', { text, root })}
          onFocus={() => {
            if (w.id !== activeWin?.id) focusWin(w.id);
          }}
          onClose={() => closeWin(w.id)}
          onMove={(x, y) => setWins((ws) => ws.map((v) => (v.id === w.id ? { ...v, x, y } : v)))}
          onTab={(t) => setWins((ws) => ws.map((v) => (v.id === w.id ? { ...v, tab: t } : v)))}
        />
      </Suspense>
    );
    return [{ w, d, floating: docked ? null : view(false), inPanel: docked && w.id === activeWin?.id ? view(true) : null }];
  });
  const activeView = winViews.find((v) => v.w.id === activeWin?.id);
  const activeDev = activeView?.d;
  const shownTab = docked && sideTab === 'dev' && activeDev ? 'dev' : infoTab;
  const devTools = (
    <>
      <span className={styles.barLabel}>Urządzenia</span>
      <div className={styles.tiles}>
        {deviceTypes.map((t) => (
          <button
            type="button"
            key={t}
            className={styles.tile}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('application/x-netsim', t);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            onClick={() => (PORTS_EDITABLE.includes(t) ? setNewDev({ type: t }) : placeDevice(t))}
            title={`${TYPE_LABEL[t]} – przeciągnij na schemat`}
          >
            <DeviceIcon type={t} size={26} />
            <span>{TYPE_LABEL[t]}</span>
          </button>
        ))}
      </div>
      <span className={styles.sep} />
      <span className={styles.barLabel}>Narzędzie</span>
      <div className={styles.group} role="group" aria-label="Narzędzie">
        {(
          [
            ['select', 'pointer', 'Wskaż', 'Wskaż i przesuń'],
            ['area', 'marquee', 'Zaznacz', 'Zaznacz obszar'],
            ['link', 'cable', 'Kabel', 'Połącz kablem'],
            ['delete', 'trash', 'Usuń', 'Usuń element'],
          ] as [Tool, UiIconName, string, string][]
        ).map(([t, ic, l, tip]) => (
          <Button
            key={t}
            title={tip}
            on={tool === t}
            onClick={() => {
              setTool(t);
              setLinkStart(null);
              setPortPick(null);
            }}
          >
            <UiIcon name={ic} />
            <span className={styles.tlabel}>{l}</span>
          </Button>
        ))}
      </div>
      <span className={styles.barLabel}>Opisy</span>
      <div className={styles.group} role="group" aria-label="Opisy">
        {(
          [
            ['text', 'T', 'Tekst', 'Kliknij w obszarze roboczym, aby wstawić napis'],
            ['zone', '▭', 'Obszar', 'Przeciągnij, aby narysować obszar, np. „Sieć A”'],
          ] as [Tool, string, string, string][]
        ).map(([t, ic, l, tip]) => (
          <Button
            key={t}
            title={tip}
            on={tool === t}
            onClick={() => {
              setTool(tool === t ? 'select' : t);
              setLinkStart(null);
              setPortPick(null);
            }}
          >
            <span aria-hidden="true" className={t === 'text' ? styles.toolT : undefined}>
              {ic}
            </span>
            <span className={styles.tlabel}>{l}</span>
          </Button>
        ))}
      </div>
    </>
  );
  const sideInfo =
    infoTab === 'help' ? (
      <Suspense fallback={null}>
        <HelpPanel packs={packs} />
      </Suspense>
    ) : lessonEdit ? (
      <Suspense fallback={null}>
        <LessonEditor
          net={net}
          title={lesson?.title ?? (scenarioId === 'empty' ? 'Moje ćwiczenie' : sc.title)}
          onSave={saveLesson}
          onCancel={() => setLessonEdit(false)}
        />
      </Suspense>
    ) : (
      <ScenarioInfo
        title={lesson?.title ?? sc.title}
        level={tasksOn ? (lesson?.level ?? sc.level) : undefined}
        fromFile={!!lesson}
        description={lesson?.description ?? sc.description}
        tasksOn={tasksOn}
        tasks={tasks}
        done={done}
        onToggle={(i) => setDone((d) => ({ ...d, [i]: !d[i] }))}
        onEdit={() => setLessonEdit(true)}
      />
    );

  return (
    <div className={`${styles.root} ${styles.uiLab} ${fill ? styles.fill : ''}`}>
      <div className={styles.frame} ref={frameRef} style={frameStyle}>
        {/* ---------- góra: scenariusze, pakiety, tryb ---------- */}
        <header className={styles.topbar}>
          <div className={styles.brand}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="5" cy="12" r="3" fill="currentColor" />
              <circle cx="19" cy="5" r="3" fill="currentColor" />
              <circle cx="19" cy="19" r="3" fill="currentColor" />
              <path d="M7.5 10.8 16.5 6.2M7.5 13.2l9 4.6" stroke="currentColor" strokeWidth="2" />
            </svg>
            <strong>Symulator sieci</strong>
          </div>
          {/* Sieć: nowa, otwórz, zapisz, opis i zadania (scenariusz nauczyciela), reset */}
          <div className={styles.menuWrap} ref={netBtnRef}>
            <Button on={netOpen} onClick={() => setNetOpen((o) => !o)} aria-expanded={netOpen}>
              <span aria-hidden="true">🖧</span>
              <span>Sieć</span>
              <span aria-hidden="true">▾</span>
            </Button>
            {netOpen && (
              <div className={styles.menuPop} role="menu" aria-label="Sieć">
                {!lockScenario && (
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => {
                      setNetOpen(false);
                      openScenario('empty', true);
                    }}
                    title="Czysta kartka bez urządzeń"
                  >
                    Nowa pusta sieć
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  className={styles.menuItem}
                  onClick={() => {
                    fileRef.current?.click();
                    setNetOpen(false);
                  }}
                  title="Wczytaj sieć albo scenariusz nauczyciela z pliku JSON"
                >
                  Otwórz z pliku…
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.menuItem}
                  onClick={() => {
                    exportJson();
                    setNetOpen(false);
                  }}
                  title="Zapisz sieć do pliku JSON – razem z opisem i zadaniami, jeśli je dodano"
                >
                  Zapisz do pliku…
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.menuItem}
                  onClick={() => {
                    setLessonEdit(true);
                    setSideTab('tasks');
                    setNetOpen(false);
                  }}
                  title="Tytuł, opis i zadania ćwiczenia z automatycznym sprawdzeniem (dla nauczyciela)"
                >
                  Opis i zadania…
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.menuItem}
                  onClick={() => {
                    mapRef.current?.click();
                    setNetOpen(false);
                  }}
                  title="Plan budynku albo piętra pod schematem – projektuj sieć na mapie (zapisuje się razem z siecią)"
                >
                  {net.backdrop ? 'Zmień mapę…' : 'Wczytaj mapę…'}
                </button>
                {net.backdrop && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      className={styles.menuItem}
                      onClick={() => {
                        const b = netRef.current.backdrop!;
                        b.opacity = b.opacity >= 0.9 ? 0.25 : b.opacity >= 0.5 ? 1 : 0.5;
                        bump();
                      }}
                      title="Jak mocno widać mapę: 25%, 50%, 100%"
                    >
                      Krycie mapy: {Math.round(net.backdrop.opacity * 100)}%
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={styles.menuItem}
                      onClick={() => {
                        delete netRef.current.backdrop;
                        setNetOpen(false);
                        say('Usunięto mapę spod schematu.');
                        bump();
                      }}
                    >
                      Usuń mapę
                    </button>
                  </>
                )}
                <button
                  type="button"
                  role="menuitem"
                  className={`${styles.menuItem} ${armReset ? styles.menuItemWarn : ''}`}
                  onClick={() => {
                    if (!armReset) {
                      setArmReset(true);
                      window.setTimeout(() => setArmReset(false), 3000);
                      return;
                    }
                    setArmReset(false);
                    setNetOpen(false);
                    resetNet();
                  }}
                  title="Przywraca sieć do stanu początkowego scenariusza"
                >
                  {armReset ? 'Na pewno? Kliknij ponownie' : 'Reset'}
                </button>
              </div>
            )}
          </div>

          {/* Edytuj: wyczyść tablice, kopiuj, wklej */}
          <div className={styles.menuWrap} ref={editBtnRef}>
            <Button on={editOpen} onClick={() => setEditOpen((o) => !o)} aria-expanded={editOpen}>
              <span aria-hidden="true">✎</span>
              <span>Edytuj</span>
              <span aria-hidden="true">▾</span>
            </Button>
            {editOpen && (
              <div className={styles.menuPop} role="menu" aria-label="Edytuj">
                <button
                  type="button"
                  role="menuitem"
                  className={styles.menuItem}
                  onClick={() => {
                    clearTables();
                    setEditOpen(false);
                  }}
                  title="Czyści tablice ARP, sąsiadów, MAC i pamięć DNS"
                >
                  Wyczyść tablice
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.menuItem}
                  disabled={!sel.length}
                  onClick={() => {
                    copySel();
                    setEditOpen(false);
                  }}
                  title="Kopiuje zaznaczone urządzenia i kable między nimi"
                >
                  Kopiuj zaznaczone <kbd className={styles.kbd}>Ctrl+C</kbd>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.menuItem}
                  disabled={!clipRef.current}
                  onClick={() => {
                    ptrRef.current = null;
                    askPaste();
                    setEditOpen(false);
                  }}
                  title="Wkleja skopiowane urządzenia – możesz wybrać, czy zachować ich konfigurację"
                >
                  Wklej <kbd className={styles.kbd}>Ctrl+V</kbd>
                </button>
              </div>
            )}
          </div>

          {/* Scenariusze */}
          {lockScenario ? (
            <span className={styles.lockedTitle}>{sc.title}</span>
          ) : (
            <div className={styles.menuWrap} ref={scenBtnRef}>
              <Button on={scenOpen} onClick={() => setScenOpen((o) => !o)} aria-expanded={scenOpen}>
                <span aria-hidden="true">▤</span>
                <span>Scenariusz: {sc.short ?? sc.title}</span>
                <span aria-hidden="true">▾</span>
              </Button>
              {scenOpen && (
                <div className={styles.menuPop} role="menu" aria-label="Scenariusze">
                  {shown.map((s, i) => (
                    <button
                      type="button"
                      key={s.id}
                      role="menuitem"
                      className={`${styles.menuItem} ${s.id === scenarioId ? styles.menuItemOn : ''}`}
                      onClick={() => {
                        if (s.id !== scenarioId) openScenario(s.id, false);
                        setScenOpen(false);
                      }}
                      title={s.id === 'empty' ? s.title : `${i + 1}. ${s.title}`}
                      aria-pressed={s.id === scenarioId}
                    >
                      {s.id !== 'empty' && <span className={styles.caseNo}>{i + 1}</span>}
                      {s.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {shownVariants.length > 1 && (
            <Button on={pickStart} onClick={() => setPickStart((o) => !o)} title="Wybierz, od jakiego stanu sieci zaczyna się scenariusz">
              Stan początkowy: {variantOf(sc, variant)?.name ?? '–'}
            </Button>
          )}
          <div className={styles.packsWrap} ref={packsBtnRef}>
            <Button on={packsOpen} onClick={() => setPacksOpen((o) => !o)} aria-expanded={packsOpen}>
              <span aria-hidden="true">▦</span>
              <span>Pakiety: {profile ? profile.name : 'własny zestaw'}</span>
              <span aria-hidden="true">▾</span>
            </Button>
            {packsOpen && (
              <div className={styles.packsPop} role="dialog" aria-label="Pakiety protokołów">
                <h4>Gotowe profile</h4>
                <div className={styles.profiles}>
                  {PROFILES.map((pr) => (
                    <button
                      type="button"
                      key={pr.id}
                      className={`${styles.profile} ${profile?.id === pr.id ? styles.profileOn : ''}`}
                      title={pr.desc}
                      onClick={() => setPacks(packSet(pr.packs), `Profil: ${pr.name}.`)}
                    >
                      <strong>{pr.name}</strong>
                    </button>
                  ))}
                </div>
                <h4>Pakiety protokołów</h4>
                <div className={styles.packList}>
                  {PACKS.map((p) => (
                    <label
                      key={p.id}
                      className={styles.packItem}
                      title={`${p.desc}${p.requires ? ` Wymaga: ${p.requires.map((r) => PACKS.find((x) => x.id === r)!.name).join(', ')}.` : ''}`}
                    >
                      <input type="checkbox" checked={packs[p.id]} onChange={() => togglePack(p.id)} />
                      <span>{p.name}</span>
                    </label>
                  ))}
                </div>
                <p className={styles.muted}>Opis pakietu pokaże się po najechaniu kursorem.</p>
              </div>
            )}
          </div>
          <span className={styles.spacer} />
          {!lockScenario && (
            <Button
              on={shareOpen}
              onClick={() => setShareOpen(true)}
              aria-label="Link do scenariusza"
              title="Adres, który otwiera ten scenariusz od razu – do wysłania uczniom"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
                <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
              </svg>
              <span className={styles.tlabel}>Link</span>
            </Button>
          )}
          <Button on={settingsOpen} onClick={() => setSettingsOpen(true)} aria-label="Ustawienia" title="Układ interfejsu i motyw">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" />
            </svg>
            <span className={styles.tlabel}>Ustawienia</span>
          </Button>
        </header>

        {/* ---------- druga linia: urządzenia i narzędzia ---------- */}
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
        <input
          ref={mapRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) loadMap(f);
          }}
        />
        {!labDock && <div className={styles.devbar}>{devTools}</div>}

        {/* ---------- środek: obszar roboczy + panel boczny ---------- */}
        <div className={styles.middle}>
          {labDock && (
            <nav className={styles.rail} aria-label="Urządzenia i narzędzia">
              {devTools}
            </nav>
          )}

          <div
            className={styles.canvasWrap}
            ref={wrapRef}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('application/x-netsim')) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
              }
            }}
            onDrop={(e) => {
              const t = e.dataTransfer.getData('application/x-netsim') as DeviceType;
              if (!t) return;
              e.preventDefault();
              // router, przełącznik i serwer: najpierw okno z rodzajem i liczbą interfejsów
              if (PORTS_EDITABLE.includes(t)) setNewDev({ type: t, at: toSvg(e) });
              else placeDevice(t, toSvg(e));
            }}
          >
            <div className={styles.scroller} ref={scrollRef}>
              <svg
                ref={svgRef}
                className={`${styles.canvas} ${tool !== 'select' ? styles.canvasTool : ''} ${panning ? styles.canvasPan : ''}`}
                width={W * zoom}
                height={H * zoom}
                viewBox={`0 0 ${W} ${H}`}
                onPointerMove={onSvgMove}
                onPointerUp={onSvgUp}
                onPointerDown={onBgDown}
                onAuxClick={(e) => e.preventDefault()}
                role="img"
                aria-label="Schemat sieci"
              >
                <defs>
                  <pattern id="nsgrid" width="24" height="24" patternUnits="userSpaceOnUse">
                    <path d="M24 0H0V24" fill="none" className={styles.gridLine} />
                  </pattern>
                  <pattern id="nsgrid5" width="120" height="120" patternUnits="userSpaceOnUse">
                    <rect width="120" height="120" fill="url(#nsgrid)" />
                    <path d="M120 0H0V120" fill="none" className={styles.gridMajor} />
                  </pattern>
                </defs>
                <rect width={W} height={H} fill="url(#nsgrid5)" />
                {net.backdrop && (
                  <image
                    href={net.backdrop.src}
                    x={net.backdrop.x}
                    y={net.backdrop.y}
                    width={net.backdrop.w}
                    height={net.backdrop.h}
                    opacity={net.backdrop.opacity}
                    preserveAspectRatio="none"
                    pointerEvents="none"
                    aria-label="Mapa pod schematem"
                  />
                )}
                <rect x={0.5} y={0.5} width={W - 1} height={H - 1} fill="none" className={styles.gridEdge} />

                <NotesLayer
                  notes={allNotes}
                  kind="zone"
                  selected={selNote}
                  editing={editNote}
                  zoom={zoom}
                  interactive={tool === 'select' || tool === 'delete'}
                  onDown={onNoteDown}
                />

                {net.links.map((l) => {
                  const a = getDev(net, l.a.dev);
                  const b = getDev(net, l.b.dev);
                  if (!a || !b) return null;
                  const sa = ifaceStatus(net, a, getIface(a, l.a.iface)!);
                  const sb = ifaceStatus(net, b, getIface(b, l.b.iface)!);
                  const hot = hotLinks.get(l.id);
                  // kabel to linia łamana: urządzenie → punkty załamania → urządzenie
                  const pts = linkPoints(a, b, l.bends);
                  const len = pathLength(pts) || 1;
                  const pa = pointAtDist(pts, Math.min(len * 0.4, 44));
                  const pb = pointAtDist(pts, -Math.min(len * 0.4, 44));
                  const la = pointAtDist(pts, Math.min(len * 0.3, 60));
                  const lb = pointAtDist(pts, -Math.min(len * 0.3, 60));
                  const mid = pointAt(pts, 0.5);
                  // etykieta obok kabla: przesunięcie w bok od kierunku odcinka
                  const side = (q: { dx: number; dy: number }) => ({ x: -q.dy * 11, y: q.dx * 11 + 3 });
                  const na = side(la);
                  const nb = side(lb);
                  const nm = side(mid);
                  const col = (s: string) => (s === 'up' ? '#16a34a' : s === 'disabled' ? '#dc2626' : '#f59e0b');
                  const on = selLink === l.id;
                  return (
                    <g
                      key={l.id}
                      className={`${tool === 'delete' ? styles.linkDel : ''} ${on ? styles.linkSel : ''}`}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        if (tool === 'delete') {
                          e.stopPropagation();
                          deleteLink(l.id);
                        } else if (tool === 'select' || tool === 'area') {
                          // kliknięty kabel jest zaznaczony – Delete albo Backspace go usuwa
                          e.stopPropagation();
                          if (!on) say('Kabel zaznaczony. Dwuklik na kablu dodaje punkt załamania – przeciągnij go, np. wzdłuż koryta kablowego.');
                          setSelLink(l.id);
                          setSel([]);
                          setSelNote(null);
                        }
                      }}
                      onDoubleClick={(e) => {
                        if (tool !== 'select') return;
                        e.stopPropagation();
                        l.bends = insertBend(a, b, l.bends ?? [], { x: snap(toSvg(e).x), y: snap(toSvg(e).y) });
                        setSelLink(l.id);
                        say('Dodano punkt załamania. Przeciągnij go; dwuklik na punkcie go usuwa.');
                        bump();
                      }}
                    >
                      <polyline points={svgPoints(pts)} fill="none" stroke="transparent" strokeWidth={14} />
                      <polyline
                        points={svgPoints(pts)}
                        fill="none"
                        strokeLinejoin="round"
                        className={`${styles.link} ${l.loss ? styles.linkLossy : ''}`}
                        style={hot ? { stroke: hot, strokeWidth: 4 } : undefined}
                        strokeDasharray={sa === 'up' && sb === 'up' ? (l.loss ? '10 3 2 3' : undefined) : '6 5'}
                      />
                      <circle cx={pa.x} cy={pa.y} r={5} fill={col(sa)} />
                      <circle cx={pb.x} cy={pb.y} r={5} fill={col(sb)} />
                      <text x={la.x + na.x} y={la.y + na.y} className={`${styles.portLabel} ${ink(la.x + na.x, la.y + na.y)}`} textAnchor="middle">
                        {shortIfName(l.a.iface)}
                      </text>
                      <text x={lb.x + nb.x} y={lb.y + nb.y} className={`${styles.portLabel} ${ink(lb.x + nb.x, lb.y + nb.y)}`} textAnchor="middle">
                        {shortIfName(l.b.iface)}
                      </text>
                      {!!l.loss && (
                        <g className={styles.lossTag} transform={`translate(${mid.x - nm.x * 1.6} ${mid.y - nm.y * 1.6 + 4})`}>
                          <title>{`Na tym kablu ginie średnio ${l.loss}% ramek`}</title>
                          <rect x={-38} y={-10} width={76} height={19} rx={9.5} />
                          <text x={0} y={4} textAnchor="middle">{`utrata ${l.loss}%`}</text>
                        </g>
                      )}
                      {on &&
                        tool === 'select' &&
                        (l.bends ?? []).map((p, k) => (
                          <circle
                            key={k}
                            cx={p.x}
                            cy={p.y}
                            r={6}
                            className={styles.bendHandle}
                            onPointerDown={(e) => {
                              if (e.button !== 0) return;
                              e.stopPropagation();
                              bendDrag.current = { link: l.id, index: k, moved: false };
                              svgRef.current?.setPointerCapture(e.pointerId);
                            }}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              l.bends = l.bends!.filter((_, n) => n !== k);
                              if (!l.bends.length) delete l.bends;
                              bump();
                            }}
                          >
                            <title>Punkt załamania – przeciągnij; dwuklik usuwa</title>
                          </circle>
                        ))}
                    </g>
                  );
                })}

                {packs.transition &&
                  net.devices.flatMap((d) =>
                    d.ifaces
                      .filter((i) => i.tunnel)
                      .map((i) => {
                        const t = i.tunnel!;
                        const far = net.devices.find(
                          (x) => x.id !== d.id && x.ifaces.some((j) => !j.tunnel && (sameIp(j.ip, t.remote) || j.ip6.some((a) => sameIp(a.addr, t.remote)))),
                        );
                        if (!far) return null;
                        const back = far.ifaces.find((j) => j.tunnel && sameIp(j.tunnel.remote, t.local) && sameIp(j.tunnel.local, t.remote));
                        if (back && far.id < d.id) return null; // para rysowana raz
                        const mx = (d.x + far.x) / 2;
                        const my = Math.min(d.y, far.y) - 70 - Math.abs(far.x - d.x) * 0.12;
                        return (
                          <g key={`tun-${d.id}-${i.name}`} style={{ ['--tc' as string]: PROTO_COLORS.TUNNEL }}>
                            <path
                              d={`M${d.x} ${d.y - 28} Q ${mx} ${my} ${far.x} ${far.y - 28}`}
                              className={`${styles.tunnelArc} ${back ? '' : styles.tunnelArcHalf}`}
                            />
                            <text x={mx} y={(Math.min(d.y, far.y) - 28 + my) / 2 + 4} textAnchor="middle" className={styles.tunnelLabel}>
                              {back ? `tunel ${t.mode}: ${i.name} ↔ ${back.name}` : `tunel ${t.mode} ${i.name} – drugi koniec nieskonfigurowany`}
                            </text>
                          </g>
                        );
                      }),
                  )}

                {tool === 'link' && linkStart && mouse && pos(linkStart.dev) && (
                  <line x1={pos(linkStart.dev)!.x} y1={pos(linkStart.dev)!.y} x2={mouse.x} y2={mouse.y} className={styles.linkGhost} />
                )}

                {net.devices.map((d) => {
                  const busy = moving.some((e) => e.to === d.id && playhead - e.t > 0.85);
                  const ip4 = packs.ipv4 ? firstIp(d) : '';
                  const ip6 = packs.ipv6 ? firstIp6(d) : '';
                  return (
                    <g
                      key={d.id}
                      transform={`translate(${d.x},${d.y})`}
                      className={`${styles.dev} ${linkStart?.dev === d.id ? styles.devLinking : ''} ${tool === 'delete' ? styles.devDel : ''} ${sel.includes(d.id) ? styles.devSel : ''} ${ink(d.x, d.y + 50)}`}
                      onPointerDown={(e) => onDevDown(e, d.id)}
                    >
                      <rect x={-36} y={-30} width={72} height={60} rx={10} className={`${styles.devHalo} ${busy ? styles.devBusy : ''}`} />
                      <DeviceGlyph type={d.type} />
                      {(d.os === 'windows' || d.os === 'linux') && (
                        <text y={-36} textAnchor="middle" className={styles.osTag}>
                          {d.os === 'windows' ? 'Okienka' : 'Pingwinek'}
                        </text>
                      )}
                      <text y={42} textAnchor="middle" className={styles.devName}>
                        {d.name}
                      </text>
                      {d.type !== 'switch' && (
                        <>
                          <text y={56} textAnchor="middle" className={styles.devIp}>
                            {ip4 || ip6 || (d.dhcp && packs.dhcp ? 'DHCP…' : d.slaac ? 'SLAAC…' : 'brak adresu')}
                          </text>
                          {ip4 && ip6 && (
                            <text y={69} textAnchor="middle" className={styles.devIp}>
                              {ip6}
                            </text>
                          )}
                        </>
                      )}
                    </g>
                  );
                })}

                <NotesLayer
                  notes={allNotes}
                  kind="text"
                  selected={selNote}
                  editing={editNote}
                  zoom={zoom}
                  interactive={tool === 'select' || tool === 'delete'}
                  onDown={onNoteDown}
                />

                {band && (
                  <rect
                    x={Math.min(band.x0, band.x1)}
                    y={Math.min(band.y0, band.y1)}
                    width={Math.abs(band.x1 - band.x0)}
                    height={Math.abs(band.y1 - band.y0)}
                    className={styles.selBand}
                  />
                )}

                {draft && (
                  <rect
                    x={Math.min(draft.x0, draft.x1)}
                    y={Math.min(draft.y0, draft.y1)}
                    width={Math.abs(draft.x1 - draft.x0)}
                    height={Math.abs(draft.y1 - draft.y0)}
                    rx={14}
                    className={styles.zoneDraft}
                  />
                )}

                {moving.map((e) => {
                  const a = pos(e.from);
                  const b = pos(e.to);
                  if (!a || !b) return null;
                  const f = Math.min(1, Math.max(0, playhead - e.t));
                  const s = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
                  // pakiet jedzie po trasie kabla (z punktami załamania), w kierunku od nadawcy
                  const lk = e.linkId ? net.links.find((l) => l.id === e.linkId) : undefined;
                  const bends = lk?.bends ? (lk.a.dev === e.from ? lk.bends : [...lk.bends].reverse()) : undefined;
                  const q = pointAt(linkPoints(a, b, bends), s);
                  const x = q.x - q.dy * 7;
                  const y = q.y + q.dx * 7;
                  const c = PROTO_COLORS[e.protocol];
                  const enc = !!e.frame.ip?.tcp?.app?.enc;
                  return (
                    <g
                      key={e.id}
                      transform={`translate(${x},${y})`}
                      className={styles.packet}
                      onPointerDown={(ev) => {
                        ev.stopPropagation();
                        selectEvent(e);
                      }}
                    >
                      <title>{e.summary}</title>
                      <rect x={-13} y={-9} width={26} height={18} rx={3} fill={c} stroke="#fff" strokeWidth={1.5} />
                      <path d="M-13 -9 L0 1 L13 -9" fill="none" stroke="#fff" strokeWidth={1.5} />
                      {enc && (
                        <text x={9} y={-8} fontSize={11}>
                          🔒
                        </text>
                      )}
                      {e.id === selEvent && <rect x={-17} y={-13} width={34} height={26} rx={5} fill="none" stroke={c} strokeWidth={2} />}
                      <text y={22} textAnchor="middle" className={styles.packetLabel} fill={c}>
                        {PROTO_LABEL[e.protocol]}
                      </text>
                    </g>
                  );
                })}

                {drops.map((e) => {
                  const p = pos(e.kind === 'hop' ? e.to : e.from);
                  if (!p) return null;
                  return (
                    <g
                      key={'x' + e.id}
                      transform={`translate(${p.x + 26},${p.y - 26})`}
                      className={styles.packet}
                      onPointerDown={(ev) => {
                        ev.stopPropagation();
                        selectEvent(e);
                      }}
                    >
                      <title>{e.notes[e.notes.length - 1]}</title>
                      <circle r={10} fill="#dc2626" stroke="#fff" strokeWidth={1.5} />
                      <path d="M-4 -4 L4 4 M4 -4 L-4 4" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" />
                    </g>
                  );
                })}
              </svg>
              {(() => {
                const sn = allNotes.find((o) => o.id === selNote);
                const en = allNotes.find((o) => o.id === editNote);
                return (
                  <>
                    {sn && !en && (
                      <NoteToolbar
                        note={sn}
                        zoom={zoom}
                        onChange={(p) => updateNote(sn.id, p)}
                        onEdit={() => setEditNote(sn.id)}
                        onDelete={() => deleteNote(sn.id)}
                        onOrder={(w) => orderNote(sn.id, w)}
                      />
                    )}
                    {en && <NoteEditor key={en.id} note={en} zoom={zoom} onDone={(t) => finishEdit(en.id, t)} />}
                  </>
                );
              })()}
            </div>

            <div className={styles.zoomBar} role="group" aria-label="Widok obszaru roboczego">
              <button type="button" onClick={() => zoomTo(zoomRef.current / 1.2)} title="Pomniejsz (Ctrl + kółko)" aria-label="Pomniejsz">
                −
              </button>
              <button type="button" onClick={() => zoomTo(1)} title="Rzeczywisty rozmiar" className={styles.zoomVal}>
                {Math.round(zoom * 100)}%
              </button>
              <button type="button" onClick={() => zoomTo(zoomRef.current * 1.2)} title="Powiększ (Ctrl + kółko)" aria-label="Powiększ">
                +
              </button>
              <button type="button" onClick={() => fitView(true)} title="Pokaż całą sieć">
                Dopasuj
              </button>
            </div>

            {!net.devices.length && (
              <div className={styles.emptyCanvas}>
                <strong>Pusty obszar roboczy</strong>
                <span>Przeciągnij urządzenie z paska po lewej.</span>
              </div>
            )}

            <div className={styles.hintBar}>
              {toast ||
                (tool === 'link'
                  ? linkStart
                    ? `Kabel z ${getDev(net, linkStart.dev)?.name ?? '?'} ${linkStart.iface} – kliknij drugie urządzenie · Esc – anuluj`
                    : 'Kliknij pierwsze urządzenie.'
                  : tool === 'delete'
                    ? 'Kliknij element, aby go usunąć.'
                    : tool === 'text'
                      ? 'Kliknij, gdzie ma być napis · Ctrl+Enter – koniec'
                      : tool === 'zone'
                        ? 'Przeciągnij, aby narysować obszar.'
                        : selLink
                          ? 'Kabel · Delete – usuń · Esc – odznacz'
                          : sel.length
                            ? `Zaznaczono: ${sel.length} · Ctrl+C / Ctrl+V – kopiuj · Delete – usuń · Esc – odznacz`
                            : tool === 'area'
                              ? 'Przeciągnij prostokąt wokół urządzeń · Ctrl+klik – dodaj lub odejmij'
                              : selNote
                                ? 'Opis · Enter – edytuj · Delete – usuń'
                                : 'Kliknij urządzenie – okno · przeciągnij tło – przesuń · Shift+przeciągnij – zaznacz · Ctrl+kółko – powiększ')}
            </div>

            {pickStart && shownVariants.length > 1 && (
              <div className={styles.startPick} role="dialog" aria-label="Wybór stanu początkowego">
                <div className={styles.startPickBox}>
                  <h4>{sc.title}</h4>
                  <div className={styles.startPickList}>
                    {shownVariants.map((v) => (
                      <button
                        type="button"
                        key={v.id}
                        className={`${styles.startPickItem} ${v.id === variant ? styles.startPickOn : ''}`}
                        onClick={() => {
                          loadScenario(scenarioId, true, v.id);
                          setPickStart(false);
                          say(`Stan początkowy: ${v.name}.`);
                        }}
                      >
                        <strong>
                          {v.name}
                          {v.id === (sc.start ?? sc.variants![0].id) ? ' (domyślny)' : ''}
                        </strong>
                        {v.description && <span>{v.description}</span>}
                      </button>
                    ))}
                  </div>
                  <Button onClick={() => setPickStart(false)}>Zostaw obecny stan</Button>
                </div>
              </div>
            )}

            {portPick && getDev(net, portPick.dev) && (
              <PortPicker
                net={net}
                devId={portPick.dev}
                x={portPick.x}
                y={portPick.y}
                bounds={wrapRef.current}
                step={linkStart ? 2 : 1}
                packs={packs}
                onPick={(iface) => pickPort(portPick.dev, iface)}
                onClose={() => setPortPick(null)}
              />
            )}

            {winViews.map((v) => v.floating)}
          </div>

          <div
            className={styles.vsplit}
            onPointerDown={startSplit('side')}
            role="separator"
            aria-orientation="vertical"
            aria-label="Zmień szerokość panelu bocznego"
          />

          <aside className={styles.side}>
            {/* karty: każde otwarte urządzenie ma swoją kartę – przełączanie bez klikania w schemat */}
            <div className={styles.ctabs} role="tablist" aria-label="Panel boczny" onKeyDown={tabKeys}>
              <span className={styles.ctabsDev}>
                {labDock &&
                  winViews.map(({ w, d }) => {
                    const on = shownTab === 'dev' && activeWin?.id === w.id;
                    return (
                      <span key={w.id} className={`${styles.ctab} ${on ? styles.ctabOn : ''}`}>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={on}
                          tabIndex={on ? 0 : -1}
                          onClick={() => {
                            focusWin(w.id);
                            setSideTab('dev');
                          }}
                        >
                          <DeviceIcon type={d.type} size={18} />
                          {d.name}
                          {(d.os === 'windows' || d.os === 'linux') && <span className={styles.muted}>{d.os === 'linux' ? 'Pingwinek' : 'Okienka'}</span>}
                        </button>
                        <button type="button" className={styles.ctabClose} onClick={() => closeWin(w.id)} aria-label={`Zamknij ${d.name}`} title="Zamknij">
                          ✕
                        </button>
                      </span>
                    );
                  })}
              </span>
              {infoTabs.map(([k, l], n) => (
                <span key={k} className={`${styles.ctab} ${n === 0 ? styles.ctabRest : ''} ${shownTab === k ? styles.ctabOn : ''}`}>
                  <button type="button" role="tab" aria-selected={shownTab === k} tabIndex={shownTab === k ? 0 : -1} onClick={() => setSideTab(k)}>
                    {l}
                  </button>
                </span>
              ))}
            </div>
            {shownTab === 'dev' && labDock && activeView ? (
              <div className={styles.sideWin} id={sidePanelId} role="tabpanel">
                {activeView?.inPanel}
              </div>
            ) : (
              <div className={styles.sideBody} id={sidePanelId} role="tabpanel">
                {shownTab === 'dev' && !wins.length && <p className={styles.muted}>Kliknij urządzenie na schemacie.</p>}
                {sideInfo}
              </div>
            )}
          </aside>
        </div>

        <div
          className={styles.hsplit}
          onPointerDown={startSplit('bottom')}
          role="separator"
          aria-orientation="horizontal"
          aria-label="Zmień wysokość dolnego panelu"
        />

        {/* ---------- dół: odtwarzanie, lista zdarzeń i diagram ---------- */}
        <section className={styles.bottom}>
          <div className={styles.controls}>
            <div className={styles.group} role="group" aria-label="Tryb">
              <Button on={mode === 'sim'} onClick={() => setMode('sim')}>
                Symulacja
              </Button>
              <Button
                on={mode === 'realtime'}
                title="Czas rzeczywisty: ruch widać od razu, bez odtwarzania krok po kroku"
                onClick={() => {
                  setMode('realtime');
                  toEnd();
                }}
              >
                Na żywo
              </Button>
            </div>
            <Button onClick={() => step(-1)} title="Krok wstecz" aria-label="Krok wstecz">
              <UiIcon name="back" />
            </Button>
            <Button
              className={styles.play}
              onClick={togglePlay}
              disabled={!events.length && !simRef.current?.busy}
              title={playing ? 'Pauza' : 'Odtwórz'}
              aria-label={playing ? 'Pauza' : 'Odtwórz'}
            >
              <UiIcon name={playing ? 'pause' : 'play'} />
            </Button>
            <Button onClick={() => step(1)} title="Krok naprzód" aria-label="Krok naprzód">
              <UiIcon name="step" />
            </Button>
            {/* oś czasu: przeciągnij albo kliknij – zastępuje „na początek”, „na koniec” i licznik kroków */}
            <input
              type="range"
              className={styles.timeline}
              min={0}
              max={Math.max(endT, 1)}
              step={0.1}
              value={Math.min(playhead, Math.max(endT, 1))}
              onChange={(e) => {
                const v = Number(e.target.value);
                setPlaying(false);
                if (v >= endT) toEnd();
                else {
                  if (v > phRef.current) advance(v);
                  seek(v);
                }
              }}
              aria-label="Oś czasu – krok symulacji"
              aria-valuetext={`krok ${Math.floor(playhead)} z ${Math.ceil(endT)}`}
              disabled={mode === 'realtime' || !endT}
            />
            <span className={styles.clock} aria-hidden="true">
              {Math.floor(playhead)} / {Math.ceil(endT)}
            </span>
            <select
              className={styles.speedSel}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              aria-label="Tempo odtwarzania"
              title="Tempo odtwarzania"
            >
              {[0.25, 0.5, 1, 2, 4].map((v) => (
                <option key={v} value={v}>
                  {String(v).replace('.', ',')}×
                </option>
              ))}
            </select>
            <ProtoFilter protos={chipProtos} filters={filters} onChange={setFilters} />
            <Button onClick={clearEvents} disabled={!events.length} title="Wyczyść zdarzenia" aria-label="Wyczyść zdarzenia">
              <UiIcon name="trash" />
            </Button>
          </div>
          <div className={styles.bottomSplit} ref={splitRef}>
            <>
              <div className={styles.pane} style={{ flexGrow: layout.list, flexBasis: 0 }}>
                <div className={styles.paneHead}>
                  Lista zdarzeń <span className={styles.muted}>({started.length})</span>
                </div>
                <div className={styles.events} ref={listRef}>
                  {!started.length ? (
                    <div className={styles.empty}>Brak ramek. Wykonaj polecenie, np. ping.</div>
                  ) : (
                    <table className={styles.evTable}>
                      <thead>
                        <tr>
                          <th>Krok</th>
                          <th>Skąd</th>
                          <th>Dokąd</th>
                          <th>Protokół</th>
                          <th>Opis</th>
                          <th>Wynik</th>
                        </tr>
                      </thead>
                      <tbody>
                        {started.slice(-400).map((e) => {
                          const live = e.kind === 'hop' && e.t <= playhead && playhead < e.t + 1;
                          return (
                            <tr key={e.id} className={`${e.id === selEvent ? styles.evSel : ''} ${live ? styles.evLive : ''}`} onClick={() => selectEvent(e)}>
                              <td>{e.t}</td>
                              <td>{getDev(net, e.from)?.name ?? '?'}</td>
                              <td>{e.kind === 'drop' ? '—' : (getDev(net, e.to)?.name ?? '?')}</td>
                              <td className={styles.evProto}>
                                {(() => {
                                  const tr = transportOf(e.frame);
                                  return tr && tr !== e.protocol ? (
                                    <span className={styles.chip} style={{ background: PROTO_COLORS[tr] }}>
                                      {tr}
                                    </span>
                                  ) : null;
                                })()}
                                <span className={styles.chip} style={{ background: PROTO_COLORS[e.protocol] }}>
                                  {PROTO_LABEL[e.protocol]}
                                </span>
                              </td>
                              <td className={styles.evSum}>
                                {e.summary}
                                {(() => {
                                  const tr = transportOf(e.frame);
                                  const info = tr ? l4Info(e.frame, tr !== e.protocol && !e.summary.startsWith('TCP ')) : '';
                                  return info ? <span className={styles.evL4}> · {info}</span> : null;
                                })()}
                              </td>
                              <td>
                                {e.dropped ? (
                                  <span className={styles.bad} title={e.notes[e.notes.length - 1]}>
                                    ✗
                                  </span>
                                ) : (
                                  <span className={styles.good}>✓</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
              <div
                className={styles.vsplit}
                onPointerDown={startSplit('list')}
                role="separator"
                aria-orientation="vertical"
                aria-label="Zmień proporcje listy i diagramu"
              />
            </>
            <div className={styles.pane} style={{ flexGrow: 1 - layout.list, flexBasis: 0 }}>
              <div className={styles.paneHead}>
                Diagram sekwencji
                <span className={styles.spacer} />
                {runs.length > 0 && (
                  <select
                    className={styles.runSel}
                    value={seqRun ?? runs[runs.length - 1]}
                    onChange={(e) => setSeqRun(Number(e.target.value))}
                    aria-label="Przebieg na diagramie"
                  >
                    {runs.map((r) => (
                      <option key={r} value={r}>
                        {runLabels[r]}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className={styles.events}>
                <SequenceDiagram events={seqEvents} net={net} playhead={playhead} selected={selEvent} onSelect={selectEvent} />
              </div>
            </div>
          </div>
        </section>
        <footer className={styles.footer}>
          {COPYRIGHT}
          {net.devices.some((x) => x.os === 'windows' || x.os === 'linux' || x.type === 'router' || x.type === 'switch') && <> · {TRADEMARKS}</>}
        </footer>
      </div>
      <Suspense fallback={null}>
        {settingsOpen && <Settings onClose={closeSettings} />}
        {newDev && (
          <NewDevice
            type={newDev.type}
            onClose={closeNewDev}
            onAdd={(l) => {
              placeDevice(newDev.type, newDev.at, l);
              setNewDev(null);
            }}
          />
        )}
        {pasteOpen && clipRef.current && <PasteDialog clip={clipRef.current} onPaste={doPaste} onClose={closePaste} />}
        {shareOpen && <ShareLink scenarios={shown} current={{ scenario: scenarioId, variant, tasks: tasksOn, lock: false }} onClose={closeShare} />}
      </Suspense>
    </div>
  );
}

function PortPicker({
  net,
  devId,
  x,
  y,
  bounds,
  step,
  packs,
  onPick,
  onClose,
}: {
  net: Network;
  devId: string;
  x: number;
  y: number;
  bounds: HTMLElement | null;
  step: 1 | 2;
  packs: PackSet;
  onPick: (iface: string) => void;
  onClose: () => void;
}) {
  const d = getDev(net, devId)!;
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), [devId]);
  const w = 260;
  const h = Math.min(360, 92 + d.ifaces.filter((i) => !isVirtual(i)).length * 34);
  const bw = bounds?.clientWidth ?? 800;
  const bh = bounds?.clientHeight ?? 600;
  const left = Math.max(6, Math.min(x + 14, bw - w - 6));
  const top = Math.max(6, Math.min(y - 20, bh - h - 6));
  const phys = d.ifaces.filter((i) => !isVirtual(i));
  const anyFree = phys.some((i) => !linkAt(net, d.id, i.name));
  return (
    <div
      className={styles.portPick}
      style={{ left, top, width: w, maxHeight: h }}
      role="dialog"
      aria-label={`Wybór interfejsu: ${d.name}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className={styles.portHead}>
        <DeviceIcon type={d.type} size={18} />
        <strong>{d.name}</strong>
        <span className={styles.muted}>{step === 1 ? 'początek kabla' : 'koniec kabla'}</span>
        <span className={styles.spacer} />
        <button type="button" className={styles.winBtn} onClick={onClose} title="Anuluj (Esc)">
          ✕
        </button>
      </div>
      <div className={styles.portList}>
        <button type="button" ref={first} className={styles.portAuto} disabled={!anyFree} onClick={() => onPick('')}>
          Pierwszy wolny interfejs
        </button>
        {phys.map((i) => {
          const peer = peerOf(net, d.id, i.name);
          const pd = peer && getDev(net, peer.dev);
          const st = ifaceStatus(net, d, i);
          return (
            <button type="button" key={i.name} className={styles.portItem} disabled={!!peer} onClick={() => onPick(i.name)}>
              <span className={`${styles.dot} ${!i.up ? styles.dotOff : peer ? (st === 'up' ? styles.dotUp : styles.dotWarn) : styles.dotIdle}`} />
              <strong>{i.name}</strong>
              <span className={styles.portInfo}>
                {pd ? `zajęty → ${pd.name} ${shortIfName(peer!.iface)}` : i.up ? 'wolny' : 'wolny · wyłączony'} · {ifaceSpeed(i.name)}
                {d.type === 'switch' && packs.vlan && i.vlan !== 1 ? ` · VLAN ${i.vlan}` : ''}
                {d.type === 'router' && packs.ipv4 && i.ip ? ` · ${i.ip}` : ''}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
