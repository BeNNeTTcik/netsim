// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Obsługa klawiatury w zakładkach (wzorzec WAI-ARIA „tabs”): strzałki, Home i End przenoszą fokus
// na sąsiednią zakładkę i od razu ją wybierają. Działa dla każdej listy z role="tablist".
import type { KeyboardEvent } from 'react';

const NEXT = new Set(['ArrowRight', 'ArrowDown']);
const PREV = new Set(['ArrowLeft', 'ArrowUp']);

export function tabKeys(e: KeyboardEvent<HTMLElement>) {
  if (!NEXT.has(e.key) && !PREV.has(e.key) && e.key !== 'Home' && e.key !== 'End') return;
  const list = (e.target as HTMLElement).closest('[role="tablist"]');
  if (!list || (e.target as HTMLElement).getAttribute('role') !== 'tab') return;
  const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')];
  const at = tabs.indexOf(e.target as HTMLElement);
  const to = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (at + (NEXT.has(e.key) ? 1 : -1) + tabs.length) % tabs.length;
  e.preventDefault();
  tabs[to].focus();
  tabs[to].click();
}
