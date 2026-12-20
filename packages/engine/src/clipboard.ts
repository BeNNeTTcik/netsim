// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Kopiowanie i wklejanie fragmentu topologii (Ctrl+C / Ctrl+V na schemacie).
// Kopia to urządzenia i kable między nimi. Przy wklejaniu uczeń wybiera dla każdego rodzaju urządzenia,
// czy zachować konfigurację (adresy, trasy, usługi…), czy wstawić urządzenie „z pudełka” z tym samym układem interfejsów.
import { linkLocal } from './ipv6';
import { type Device, type DeviceType, type Link, type Network, connect, createDevice, emptyNat, getDev, layoutOf } from './model';

/** skopiowany fragment sieci – niezależny od sieci, z której pochodzi */
export interface Clip {
  devices: Device[];
  links: Link[];
}

/** czy zachować konfigurację urządzeń danego rodzaju */
export type KeepConfig = Partial<Record<DeviceType, boolean>>;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** kopiuje wskazane urządzenia i kable, które łączą je ze sobą (kable do urządzeń spoza kopii pomija) */
export function copyDevices(net: Network, ids: string[]): Clip | null {
  const set = new Set(ids);
  const devices = net.devices.filter((d) => set.has(d.id));
  if (!devices.length) return null;
  const links = net.links.filter((l) => set.has(l.a.dev) && set.has(l.b.dev));
  return clone({ devices, links });
}

/** rodzaje urządzeń w kopii z liczbą sztuk – do okna wklejania */
export function clipTypes(clip: Clip): { type: DeviceType; count: number }[] {
  const m = new Map<DeviceType, number>();
  for (const d of clip.devices) m.set(d.type, (m.get(d.type) ?? 0) + 1);
  return [...m].map(([type, count]) => ({ type, count }));
}

/** czyści to, czego urządzenie nauczyło się w działaniu sieci – kopia zaczyna z pustymi tablicami */
function forgetLearned(d: Device) {
  d.arp = [];
  d.nd = [];
  d.macTable = [];
  d.dnsCache = [];
  d.leases = [];
  d.natTable = [];
  d.bindings = [];
  d.jobs = [];
  d.inbox = [];
  d.downloads = [];
  d.page = null;
  if (d.rip) d.rip.routes = [];
  if (d.ospf) Object.assign(d.ospf, { neighbors: [], lsdb: [], seq: 0, routes: [] });
  d.nat = { ...emptyNat(), ...d.nat, table: [] };
}

/**
 * Wkleja kopię do sieci. Urządzenia dostają nowe identyfikatory, nazwy (np. PC3) i adresy MAC.
 * `dx`, `dy` – przesunięcie względem położenia oryginałów. Zwraca wklejone urządzenia.
 * Uproszczenie: kopia z konfiguracją ma te same adresy IP co oryginał – uczeń zmienia je sam.
 */
export function pasteClip(net: Network, clip: Clip, keep: KeepConfig, dx: number, dy: number): Device[] {
  const idMap = new Map<string, string>();
  const out: Device[] = [];
  for (const src of clip.devices) {
    const fresh = createDevice(net, src.type, Math.max(40, Math.round(src.x + dx)), Math.max(36, Math.round(src.y + dy)), undefined, layoutOf(src));
    let d = fresh;
    if (keep[src.type]) {
      d = Object.assign(clone(src), { id: fresh.id, name: fresh.name, x: fresh.x, y: fresh.y, clock: fresh.clock });
      forgetLearned(d);
      for (const i of d.ifaces) {
        i.mac = fresh.ifaces.find((f) => f.name === i.name)?.mac ?? i.mac;
        // adres link-local wynika z MAC (EUI-64), a adresy z SLAAC urządzenie zdobędzie od nowa
        const ll = i.ip6.some((a) => a.origin === 'link') ? [{ addr: linkLocal(i.mac), prefix: 64, origin: 'link' as const }] : [];
        i.ip6 = [...ll, ...i.ip6.filter((a) => a.origin === 'static')];
        if (d.dhcp && d.type !== 'switch') Object.assign(i, { ip: '', mask: '' });
        i.violations = 0;
        i.errDisabled = false;
        i.authMac = undefined;
      }
      net.devices[net.devices.indexOf(fresh)] = d;
    } else d.os = src.os;
    idMap.set(src.id, d.id);
    out.push(d);
  }
  for (const l of clip.links) {
    const a = idMap.get(l.a.dev);
    const b = idMap.get(l.b.dev);
    if (a && b && getDev(net, a) && getDev(net, b)) {
      const r = connect(net, a, b, l.a.iface, l.b.iface);
      if (typeof r !== 'string' && l.loss) r.loss = l.loss;
      if (typeof r !== 'string' && l.bends?.length) r.bends = l.bends.map((p) => ({ x: Math.round(p.x + dx), y: Math.round(p.y + dy) }));
    }
  }
  return out;
}
