// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Układ paneli symulatora (szerokość panelu bocznego, wysokość dolnego, proporcja listy i diagramu).
// Wzór dla kolejnych magazynów UI: stan w Zustand, zapis w localStorage przez `persist`.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface Layout {
  side: number;
  bottom: number;
  list: number;
}

interface LayoutState extends Layout {
  setLayout: (fn: (l: Layout) => Layout) => void;
}

export const DEFAULT_LAYOUT: Layout = { side: 360, bottom: 300, list: 0.55 };

export const useLayout = create<LayoutState>()(
  persist(
    (set) => ({
      ...DEFAULT_LAYOUT,
      setLayout: (fn) => set((s) => fn({ side: s.side, bottom: s.bottom, list: s.list })),
    }),
    {
      // ta sama nazwa klucza co w wersji z Docusaurusa – zapis jest w innym formacie, więc wersja 1
      name: 'netsim:layout',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ side, bottom, list }) => ({ side, bottom, list }),
    },
  ),
);
