// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Kopiowanie i wklejanie fragmentu topologii: nowe nazwy, MAC, kable i wybór konfiguracji.
import { describe, expect, it } from 'vitest';
import { clipTypes, copyDevices, pasteClip } from './clipboard';
import { connect, createDevice, emptyNetwork, type Network } from './model';

function lab(): Network {
  const net = emptyNetwork();
  const pc = createDevice(net, 'pc', 100, 100);
  const r = createDevice(net, 'router', 300, 100, undefined, { eth: 0, gig: 2, te: 1 });
  const srv = createDevice(net, 'server', 500, 100);
  pc.ifaces[0].ip = '192.168.1.10';
  pc.ifaces[0].mask = '255.255.255.0';
  pc.gateway = '192.168.1.1';
  pc.arp = [{ ip: '192.168.1.1', mac: r.ifaces[0].mac } as never];
  r.ifaces[0].ip = '192.168.1.1';
  r.routes = [{ network: '10.0.0.0', prefix: 8, nextHop: '192.168.1.254' }];
  connect(net, pc.id, r.id);
  connect(net, r.id, srv.id, 'GigabitEthernet0/1');
  return net;
}

describe('schowek topologii', () => {
  it('kopiuje tylko kable między zaznaczonymi urządzeniami', () => {
    const net = lab();
    const clip = copyDevices(net, ['d1', 'd2'])!;
    expect(clip.devices.map((d) => d.name)).toEqual(['PC1', 'R1']);
    expect(clip.links).toHaveLength(1);
    expect(clipTypes(clip)).toEqual([
      { type: 'pc', count: 1 },
      { type: 'router', count: 1 },
    ]);
    expect(copyDevices(net, [])).toBeNull();
  });

  it('wkleja z konfiguracją: nowe nazwy, MAC i puste tablice, ten sam adres i kabel', () => {
    const net = lab();
    const clip = copyDevices(net, ['d1', 'd2'])!;
    const [pc, r] = pasteClip(net, clip, { pc: true, router: true }, 40, 40);
    expect([pc.name, r.name]).toEqual(['PC2', 'R2']);
    expect([pc.x, pc.y]).toEqual([140, 140]);
    expect(pc.ifaces[0].ip).toBe('192.168.1.10');
    expect(pc.gateway).toBe('192.168.1.1');
    expect(pc.arp).toEqual([]);
    expect(pc.ifaces[0].mac).not.toBe(net.devices[0].ifaces[0].mac);
    expect(r.routes).toHaveLength(1);
    expect(r.ifaces.map((i) => i.name)).toEqual(['GigabitEthernet0/0', 'GigabitEthernet0/1', 'TenGigabitEthernet0/0']);
    const l = net.links.find((x) => x.a.dev === pc.id || x.b.dev === pc.id);
    expect(l && [l.a.dev, l.b.dev].sort()).toEqual([pc.id, r.id].sort());
    expect(net.devices).toHaveLength(5);
  });

  it('wkleja bez konfiguracji: urządzenie z pudełka z tym samym układem interfejsów', () => {
    const net = lab();
    const clip = copyDevices(net, ['d1', 'd2'])!;
    const [pc, r] = pasteClip(net, clip, { pc: false, router: false }, 0, 200);
    expect(pc.ifaces[0].ip).toBe('');
    expect(pc.gateway).toBe('');
    expect(r.routes).toEqual([]);
    expect(r.ifaces).toHaveLength(3);
    expect(net.links.filter((x) => x.a.dev === pc.id || x.b.dev === pc.id)).toHaveLength(1);
  });

  it('punkty załamania kabla przesuwają się razem z wklejonymi urządzeniami', () => {
    const net = lab();
    net.links[0].bends = [{ x: 200, y: 160 }];
    const clip = copyDevices(net, ['d1', 'd2'])!;
    const [pc] = pasteClip(net, clip, { pc: false, router: false }, 10, 200);
    const pasted = net.links.find((x) => x.a.dev === pc.id || x.b.dev === pc.id)!;
    expect(pasted.bends).toEqual([{ x: 210, y: 360 }]);
    expect(net.links[0].bends).toEqual([{ x: 200, y: 160 }]);
  });

  it('kolejne wklejenie nie psuje schowka', () => {
    const net = lab();
    const clip = copyDevices(net, ['d1'])!;
    const a = pasteClip(net, clip, { pc: true }, 10, 0)[0];
    a.ifaces[0].ip = '192.168.1.99';
    const b = pasteClip(net, clip, { pc: true }, 20, 0)[0];
    expect(b.ifaces[0].ip).toBe('192.168.1.10');
    expect(b.name).toBe('PC3');
  });
});
