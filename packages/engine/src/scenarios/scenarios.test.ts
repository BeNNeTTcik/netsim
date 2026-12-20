import { describe, expect, it } from 'vitest';
import { SCENARIO_LIST, buildScenarioChecked, loadAllScenarios } from './index';

const SCENARIOS = await loadAllScenarios();

// Szybki test każdego scenariusza i wariantu: budowa bez ostrzeżeń, unikalne nazwy urządzeń.
// Pełne przejście zadań „jak uczeń” robi tests/walk.ts (npm run test:scenarios).
describe.each(SCENARIOS.map((s) => [s.id, s] as const))('scenariusz %s', (_id, sc) => {
  const variants = sc.variants?.length ? sc.variants.map((v) => v.id) : [undefined];
  it.each(variants)('wariant %s buduje się bez ostrzeżeń', (variant) => {
    const { net, warnings } = buildScenarioChecked(sc.id, variant);
    expect(warnings).toEqual([]);
    const names = net.devices.map((d) => d.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('ma tytuł, opis i co najmniej jeden pakiet', () => {
    expect(sc.title).not.toBe('');
    expect(sc.description).not.toBe('');
    expect(sc.packs.length).toBeGreaterThan(0);
  });
});

describe('rejestr scenariuszy', () => {
  it.each(SCENARIO_LIST.map((m, i) => [m.id, m, SCENARIOS[i]] as const))('%s: nazwy i poziom jak w pliku scenariusza', (_id, m, sc) => {
    expect({ id: m.id, short: m.short, title: m.title, level: m.level, base: !!m.base }).toEqual({
      id: sc.id,
      short: sc.short,
      title: sc.title,
      level: sc.level,
      base: !!sc.base,
    });
  });
});
