// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Układ odpowiedzi trybów systemu (Okienka, Pingwinek): nagłówek, etykiety, błąd – sugestia – pomoc, pomoc polecenia.
import { describe, expect, it } from 'vitest';
import { CliActions, runCommand } from './cli';
import { OS_DOCS } from './oscli';
import { packSet } from './packs';
import { buildScenarioChecked, scenarioById } from './scenarios';

const noop = () => {};
const act = new Proxy({}, { get: () => noop }) as unknown as CliActions;

function terminal(os: 'okienka' | 'pingwinek') {
  const { net } = buildScenarioChecked('dhcp');
  const packs = packSet(scenarioById('dhcp').packs);
  const pc = net.devices.find((d) => d.type === 'pc')!;
  runCommand(net, pc, `os ${os}`, act, packs, true);
  return (line: string) => runCommand(net, pc, line, act, packs, true);
}

describe('opisy poleceń trybów systemu', () => {
  for (const [os, docs] of Object.entries(OS_DOCS))
    for (const d of docs)
      it(`${os}: ${d.verb} ma opis każdej składni`, () => {
        expect(d.about?.length).toBe(d.syntax.length);
      });
});

describe('układ odpowiedzi', () => {
  it('nagłówek i pusty wiersz na początku', () => {
    const win = terminal('okienka')('ipconfig').lines.map((l) => l.text);
    expect(win.slice(0, 2)).toEqual(['styl systemu Okienka [][]', '']);
    expect(terminal('pingwinek')('ip addr').lines[0].text).toBe('styl systemu Pingwinek (*)>');
  });

  it('etykiety z kreskami i dwukropkiem w jednej kolumnie', () => {
    const rows = terminal('okienka')('ipconfig /all')
      .lines.map((l) => l.text)
      .filter((t) => t.includes(' -'));
    expect(rows.length).toBeGreaterThan(2);
    for (const r of rows) expect(r.indexOf(':')).toBe(31);
    expect(rows.some((r) => r.startsWith('Host Name ---'))).toBe(true);
  });

  it('błąd z literówką: sugestia i pomoc', () => {
    const r = terminal('okienka')('ipconfig /renow');
    expect(r.error).toBe(true);
    expect(r.lines.slice(2).map((l) => l.text)).toEqual([
      'błąd: ipconfig nie ma opcji „/renow”',
      'sugestia: czy masz na myśli „/renew”',
      '',
      'pomoc: help ipconfig',
    ]);
  });

  it('błąd bez podobnej opcji – tylko pomoc', () => {
    const r = terminal('okienka')('ipconfig /xyz');
    expect(r.lines.slice(2).map((l) => l.text)).toEqual(['błąd: ipconfig nie ma opcji „/xyz”', '', 'pomoc: help ipconfig']);
  });

  it('nieznane polecenie – podobne polecenie i lista poleceń', () => {
    const t = terminal('pingwinek')('ip adr').lines.map((l) => l.text);
    expect(t).toContain('styl systemu Pingwinek (*)>');
    const u = terminal('okienka')('ipconfg').lines.map((l) => l.text);
    expect(u).toContain('sugestia: czy masz na myśli „ipconfig”');
    expect(u.at(-1)).toBe('pomoc: help');
  });

  it('sudo – pomoc dotyczy polecenia po sudo', () => {
    const t = terminal('pingwinek')('ip addr add 10.0.0.1/8 dev GigabitEthernet0/0').lines.map((l) => l.text);
    expect(t).toContain('sugestia: sudo ip addr add 10.0.0.1/8 dev GigabitEthernet0/0');
    expect(t.at(-1)).toBe('pomoc: help ip');
  });

  it('help: nagłówek trybu nad listą poleceń', () => {
    const t = terminal('pingwinek')('help').lines.map((l) => l.text);
    expect(t.slice(0, 2)).toEqual(['styl systemu Pingwinek (*)>', '']);
    expect(t.at(-1)).toBe('pomoc: help <polecenie> – składnia i opis polecenia');
  });

  it('help <polecenie>: nagłówek, opis, potem „składnia - opis”', () => {
    const t = terminal('okienka')('help ipconfig').lines.map((l) => l.text);
    expect(t.slice(0, 2)).toEqual(['styl systemu Okienka [][]', '']);
    expect(t[2]).toMatch(/^Pokazuje, jak karta sieciowa/);
    expect(t[3]).toBe('');
    expect(t[4]).toMatch(/^ {2}ipconfig {2,}- podstawowe informacje/);
  });
});
