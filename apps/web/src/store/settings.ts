// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Ustawienia wyglądu: motyw (jasny / ciemny / jak w systemie).
// Zapis w localStorage pod kluczem `netsim:settings` – ten sam klucz czyta skrypt w index.html przed pierwszym malowaniem.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemePref = 'light' | 'dark' | 'system';

interface SettingsState {
  theme: ThemePref;
  setTheme: (theme: ThemePref) => void;
}

export const THEMES: { id: ThemePref; name: string }[] = [
  { id: 'light', name: 'Jasny' },
  { id: 'dark', name: 'Ciemny' },
  { id: 'system', name: 'Jak w systemie' },
];

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'system',
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: 'netsim:settings',
      // wersja 2: bez wyboru układu (Konsola usunięta) – ze starego zapisu zostaje tylko motyw
      version: 2,
      storage: createJSONStorage(() => localStorage),
      migrate: (old) => ({ theme: (old as { theme?: ThemePref } | null)?.theme ?? 'system' }),
      partialize: ({ theme }) => ({ theme }),
    },
  ),
);

const darkQuery = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null);

/** Motyw, który naprawdę widać: „jak w systemie” zamienia się na jasny albo ciemny. */
export function resolveTheme(pref: ThemePref): 'light' | 'dark' {
  if (pref !== 'system') return pref;
  return darkQuery()?.matches ? 'dark' : 'light';
}

/** Ustawia `data-theme` na <html> i pilnuje zmian motywu systemu. Zwraca funkcję sprzątającą. */
export function syncTheme(): () => void {
  const apply = () => {
    document.documentElement.dataset.theme = resolveTheme(useSettings.getState().theme);
  };
  apply();
  const unsub = useSettings.subscribe(apply);
  const mq = darkQuery();
  mq?.addEventListener('change', apply);
  return () => {
    unsub();
    mq?.removeEventListener('change', apply);
  };
}
