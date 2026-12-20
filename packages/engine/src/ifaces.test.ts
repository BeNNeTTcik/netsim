// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Rodzaje i nazwy interfejsów: skróty, układ (polecenie ports), odpinanie kabli, zapis konfiguracji, stare nazwy.
import { describe, expect, it } from 'vitest';
import { CliActions, configLines, runCommand } from './cli';
import { connect, createDevice, emptyNetwork, findIfaceByName, layoutOf, normalizeNet, shortIfName, type Network } from './model';

const noop = () => {};
const act = new Proxy({}, { get: () => noop }) as unknown as CliActions;

function lab() {
  const net = emptyNetwork();
  const r = createDevice(net, 'router', 0, 0, 'R1');
  const sw = createDevice(net, 'switch', 0, 0, 'SW1');
  const pc = createDevice(net, 'pc', 0, 0, 'PC1');
  net.devices.push(r, sw, pc);
  const run = (d: typeof r, line: string) => runCommand(net, d, line, act);
  return { net, r, sw, pc, run };
}

describe('nazwy interfejsów', () => {
  it('domyślnie: komputer Gi0/0, router Gi0/0–0/3, przełącznik Gi0/1–0/8', () => {
    const { r, sw, pc } = lab();
    expect(pc.ifaces.map((i) => i.name)).toEqual(['GigabitEthernet0/0']);
    expect(r.ifaces.map((i) => shortIfName(i.name))).toEqual(['Gi0/0', 'Gi0/1', 'Gi0/2', 'Gi0/3']);
    expect(sw.ifaces[0].name).toBe('GigabitEthernet0/1');
    expect(sw.ifaces).toHaveLength(8);
  });

  it('przyjmuje pełną nazwę, skrót, spację i sam numer na przełączniku', () => {
    const { r, sw } = lab();
    for (const n of ['GigabitEthernet0/2', 'gigabitethernet 0/2', 'gi0/2', 'g0/2', 'Gig0/2']) expect(findIfaceByName(r, n)?.name).toBe('GigabitEthernet0/2');
    expect(findIfaceByName(sw, '3')?.name).toBe('GigabitEthernet0/3');
    expect(findIfaceByName(r, 'te0/0')).toBeUndefined();
    expect(findIfaceByName(r, 'eth0')).toBeUndefined();
  });
});

describe('polecenie ports', () => {
  it('ustawia grupy rodzajów i zapisuje je w konfiguracji', () => {
    const { r, run } = lab();
    const out = run(r, 'ports eth 2 gig 2 te 1');
    expect(out.lines.map((l) => l.text).join('\n')).toContain('2 × Ethernet (10 Mb/s), 2 × GigabitEthernet (1 Gb/s), 1 × TenGigabitEthernet (10 Gb/s)');
    expect(r.ifaces.map((i) => shortIfName(i.name))).toEqual(['Eth0/0', 'Eth0/1', 'Gi0/0', 'Gi0/1', 'Te0/0']);
    expect(findIfaceByName(r, 'e0/1')?.name).toBe('Ethernet0/1');
    expect(findIfaceByName(r, 't0/0')?.name).toBe('TenGigabitEthernet0/0');
    expect(configLines(r).join('\n')).toContain('ports eth 2 gig 2 te 1');
  });

  it('zachowuje konfigurację wspólnych interfejsów i odpina kable z usuniętych', () => {
    const { net, r, pc, run } = lab();
    run(r, 'ip add 10.0.0.1/24 dev g0/0');
    expect(connect(net, r.id, pc.id, 'g0/3', 'g0/0')).not.toBeTypeOf('string');
    const out = run(r, 'ports gig 2')
      .lines.map((l) => l.text)
      .join('\n');
    expect(out).toContain('Usunięte (z kablami): Gi0/2, Gi0/3');
    expect(r.ifaces[0].ip).toBe('10.0.0.1');
    expect(net.links).toHaveLength(0);
    expect(layoutOf(r)).toEqual({ eth: 0, gig: 2, te: 0 });
  });

  it('serwer dostaje karty 10 Gb/s (TenGigabitEthernet)', () => {
    const { net, run } = lab();
    const srv = createDevice(net, 'server', 0, 0, 'SRV1');
    const out = run(srv, 'ports gig 1 te 2');
    expect(out.error).toBeFalsy();
    expect(srv.ifaces.map((i) => shortIfName(i.name))).toEqual(['Gi0/0', 'Te0/0', 'Te0/1']);
    expect(layoutOf(srv)).toEqual({ eth: 0, gig: 1, te: 2 });
    expect(configLines(srv).join('\n')).toContain('ports eth 0 gig 1 te 2');
  });

  it('nowy serwer z wybranym układem (okno przy dodawaniu)', () => {
    const net = emptyNetwork();
    const srv = createDevice(net, 'server', 0, 0, 'SRV9', { eth: 0, gig: 0, te: 1 });
    expect(srv.ifaces.map((i) => i.name)).toEqual(['TenGigabitEthernet0/0']);
    // komputer nie ma wyboru – zawsze układ domyślny
    expect(createDevice(net, 'pc', 0, 0, 'PC9', { eth: 0, gig: 0, te: 2 }).ifaces).toHaveLength(1);
  });

  it('odrzuca zły układ i komputer', () => {
    const { r, pc, run } = lab();
    expect(run(r, 'ports gig 0').lines[0].text).toContain('co najmniej jeden interfejs');
    expect(run(r, 'ports gig 30').lines[0].text).toContain('najwyżej 24');
    expect(run(r, 'ports fast 2').lines[0].text).toContain('nieznany rodzaj interfejsu');
    expect(run(pc, 'ports gig 2').lines[0].text).toMatch(/nieznane polecenie|tylko na routerze/);
  });
});

it('topologia zapisana ze starymi nazwami (eth0, port1) dostaje nowe nazwy', () => {
  const old: Network = JSON.parse(
    JSON.stringify({
      devices: [
        { ...createDevice(emptyNetwork(), 'pc', 0, 0, 'PC1'), id: 'd1' },
        { ...createDevice(emptyNetwork(), 'switch', 0, 0, 'SW1'), id: 'd2' },
      ],
      links: [{ id: 'l1', a: { dev: 'd1', iface: 'eth0' }, b: { dev: 'd2', iface: 'port4' } }],
      nextId: 3,
    }),
  );
  old.devices[0].ifaces[0].name = 'eth0';
  old.devices[0].routes = [{ network: '0.0.0.0', prefix: 0, nextHop: '', iface: 'eth0' } as never];
  const n = normalizeNet(old);
  expect(n.devices[0].ifaces[0].name).toBe('GigabitEthernet0/0');
  expect(n.links[0].b.iface).toBe('GigabitEthernet0/4');
  expect((n.devices[0].routes[0] as unknown as { iface: string }).iface).toBe('GigabitEthernet0/0');
});
