// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Scenariusz nauczyciela: warunki sprawdzenia zadań oraz zapis i odczyt pliku sieci.
import { describe, expect, it } from 'vitest';
import type { SimEvent } from './engine';
import { checkProblem, emptyCheck, lessonTasks, netFile, readNetFile, runCheck, type CheckSpec, type Lesson } from './lesson';
import { packSet } from './packs';
import { buildScenario } from './scenarios';

const lan = () => buildScenario('lan');
const ok = (spec: CheckSpec, events: SimEvent[] = []) => runCheck(spec, { net: lan(), events });

describe('warunki sprawdzenia', () => {
  it('adres, port w VLAN i urządzenie', () => {
    expect(ok({ type: 'ip', device: 'PC1', address: '192.168.1.10/24' })).toBe(true);
    expect(ok({ type: 'ip', device: 'pc1', address: '192.168.1.10' })).toBe(true);
    expect(ok({ type: 'ip', device: 'PC1', address: '192.168.1.10/16' })).toBe(false);
    expect(ok({ type: 'portVlan', device: 'SW1', port: 'GigabitEthernet0/1', vlan: 1 })).toBe(true);
    expect(ok({ type: 'portVlan', device: 'SW1', port: 'GigabitEthernet0/1', vlan: 10 })).toBe(false);
    expect(ok({ type: 'route', device: 'PC1', network: '192.168.1.0/24' })).toBe(true);
    expect(ok({ type: 'gateway', device: 'PC1', address: '192.168.1.1' })).toBe(false);
    expect(ok({ type: 'dhcp', device: 'PC1' })).toBe(false);
    expect(ok({ type: 'ip', device: 'BRAK', address: '192.168.1.10' })).toBe(false);
  });

  it('ping: odpowiedź Echo Reply dotarła do nadawcy (adres albo nazwa celu)', () => {
    const net = lan();
    const pc1 = net.devices.find((d) => d.name === 'PC1')!;
    const reply = { kind: 'hop', to: pc1.id, dropped: false, frame: { ip: { src: '192.168.1.11', icmp: { type: 0 } } } } as unknown as SimEvent;
    expect(runCheck({ type: 'ping', from: 'PC1', to: '192.168.1.11' }, { net, events: [reply] })).toBe(true);
    expect(runCheck({ type: 'ping', from: 'PC1', to: 'PC2' }, { net, events: [reply] })).toBe(true);
    expect(runCheck({ type: 'ping', from: 'PC1', to: '192.168.1.12' }, { net, events: [reply] })).toBe(false);
    expect(runCheck({ type: 'ping', from: 'PC1', to: '192.168.1.11' }, { net, events: [] })).toBe(false);
  });

  it('formularz dostaje opis błędu warunku', () => {
    const net = lan();
    expect(checkProblem(emptyCheck('ping'), net)).toBe('uzupełnij pole „z urządzenia”');
    expect(checkProblem({ type: 'dhcp', device: 'PC9' }, net)).toBe('w sieci nie ma urządzenia PC9');
    expect(checkProblem({ type: 'portVlan', device: 'PC1', port: 'GigabitEthernet0/0', vlan: 10 }, net)).toBe('PC1 nie jest przełącznikiem');
    expect(checkProblem({ type: 'portVlan', device: 'SW1', port: 'GigabitEthernet0/1', vlan: 10 }, net)).toBe('');
  });
});

describe('plik sieci', () => {
  const lesson: Lesson = {
    title: 'VLAN-y',
    level: 'średni',
    description: 'Opis',
    tasks: [{ text: 'Ping', hint: 'ping 192.168.1.11', check: { type: 'ping', from: 'PC1', to: '192.168.1.11' } }, { text: 'Pytanie' }],
  };

  it('zapis i odczyt zachowują sieć i scenariusz, a stan początkowy nie trafia do pliku', () => {
    const net = lan();
    net.lesson = { ...lesson, start: lan() };
    const file = netFile(net, packSet(['ipv4']));
    expect(file.version).toBe(3);
    expect(file.net.lesson).toBeUndefined();
    expect(file.scenario).toEqual(lesson);
    const r = readNetFile(JSON.stringify(file));
    expect(r.net.devices.map((d) => d.name)).toEqual(net.devices.map((d) => d.name));
    expect(r.lesson?.tasks).toEqual(lesson.tasks);
    expect(r.lesson?.start?.devices.length).toBe(net.devices.length);
    expect(lessonTasks(r.lesson!).map((t) => !!t.check)).toEqual([true, false]);
    expect(r.warnings).toEqual([]);
  });

  it('stary plik bez scenariusza i plik z nieznanym warunkiem', () => {
    const old = readNetFile(JSON.stringify({ format: 'netsim', version: 2, scenario: 'lan', net: lan() }));
    expect(old.lesson).toBeUndefined();
    const odd = readNetFile(
      JSON.stringify({ net: lan(), scenario: { title: 'X', level: 'trudny', tasks: [{ text: 'A', check: { type: 'eval', code: 'alert(1)' } }] } }),
    );
    expect(odd.lesson?.level).toBe('podstawowy');
    expect(odd.lesson?.tasks).toEqual([{ text: 'A' }]);
    expect(odd.warnings).toEqual(['zadanie 1: nieznany warunek – uczeń zaznaczy je sam']);
  });

  it('mapa pod schematem i punkty załamania kabli są w pliku; zepsute dane – pominięte', () => {
    const net = lan();
    net.backdrop = { src: 'data:image/jpeg;base64,AAAA', x: 0, y: 0, w: 800, h: 600, opacity: 0.5, shade: { cols: 2, rows: 1, data: 'f0' } };
    net.links[0].bends = [{ x: 120, y: 240 }];
    const back = readNetFile(JSON.stringify(netFile(net, packSet(['ipv4'])))).net;
    expect(back.backdrop).toEqual(net.backdrop);
    expect(back.links[0].bends).toEqual([{ x: 120, y: 240 }]);

    const bad = JSON.parse(JSON.stringify(net));
    bad.backdrop.src = 'javascript:alert(1)';
    bad.links[0].bends = [{ x: 'a' }];
    const badShade = JSON.parse(JSON.stringify(net));
    badShade.backdrop.shade.data = 'zz';
    expect(readNetFile(JSON.stringify(badShade)).net.backdrop?.shade).toBeUndefined();
    const read = readNetFile(JSON.stringify(bad)).net;
    expect(read.backdrop).toBeUndefined();
    expect(read.links[0].bends).toBeUndefined();
  });

  it('plik, który nie jest siecią', () => {
    expect(() => readNetFile('nie json')).toThrow('plik nie jest w formacie JSON');
    expect(() => readNetFile('{"a":1}')).toThrow('w pliku nie ma sieci');
  });
});
