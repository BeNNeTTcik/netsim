import { describe, expect, it } from 'vitest';
import { SCENARIOS, buildScenarioChecked } from './index';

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
