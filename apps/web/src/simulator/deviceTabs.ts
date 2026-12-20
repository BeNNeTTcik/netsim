// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Zakładki i stan okna urządzenia – osobno od DeviceWindow.tsx, aby Simulator.tsx mógł ładować okno przez import().
import type { CliResult } from '@netsim/engine/cli';
import type { Device } from '@netsim/engine/model';
import type { PackSet } from '@netsim/engine/packs';

export type WinTab =
  | 'tools'
  | 'browser'
  | 'mail'
  | 'services'
  | 'dnsrec'
  | 'web'
  | 'files'
  | 'users'
  | 'ifaces'
  | 'ip'
  | 'routes'
  | 'dhcpc'
  | 'dhcps'
  | 'arp'
  | 'jobs'
  | 'ports'
  | 'vlans'
  | 'mac'
  | 'term'
  | 'xlat'
  | 'security';

export function tabsFor(d: Device, p: PackSet): WinTab[] {
  const t: WinTab[] = [];
  const add = (cond: boolean, ...x: WinTab[]) => cond && t.push(...x);
  switch (d.type) {
    case 'pc':
      add(true, 'tools');
      add(p.web, 'browser');
      add(p.mail, 'mail');
      add(true, 'ifaces', 'ip', 'routes');
      add(p.dhcp, 'dhcpc');
      add(true, 'arp', 'term');
      break;
    case 'server':
      add(true, 'services');
      add(p.dns, 'dnsrec');
      add(p.web, 'web');
      add(p.ftp, 'files');
      add(p.ftp || p.mail, 'users');
      add(p.dhcp, 'dhcps');
      add(true, 'ifaces', 'ip', 'routes', 'arp', 'tools', 'term');
      break;
    case 'printer':
      add(p.print, 'jobs');
      add(true, 'ifaces', 'ip', 'routes');
      add(p.dhcp, 'dhcpc');
      add(true, 'arp', 'tools', 'term');
      break;
    case 'router':
      add(true, 'ifaces', 'ip', 'routes');
      add(p.transition, 'xlat');
      add(p.dhcp, 'dhcps');
      add(true, 'arp', 'tools', 'term');
      break;
    case 'switch':
      add(true, 'ports');
      add(p.security, 'security');
      add(p.vlan, 'vlans');
      add(true, 'mac', 'term');
      break;
  }
  return t;
}

export interface Win {
  id: string;
  x: number;
  y: number;
  z: number;
  tab: WinTab;
}

export interface LastCmd {
  line: string;
  res: CliResult;
  /** odpowiednik w składni systemu urządzenia ('' – brak odpowiednika, null/undefined – urządzenie bez systemu) */
  os?: string | null;
}
