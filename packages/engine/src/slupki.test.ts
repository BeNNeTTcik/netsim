// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Tryb Słupki (router, przełącznik): poziomy dostępu, znak zachęty, skróty, tłumaczenie na polecenia symulatora.
import { describe, expect, it } from 'vitest';
import { CliActions, completeCommand, prompt, runCommand } from './cli';
import { ALL_PACKS, packSet } from './packs';
import { buildScenarioChecked, scenarioById } from './scenarios';
import { simToSlupki, slupkiDocs } from './slupki';

const noop = () => {};
const act = new Proxy({}, { get: () => noop }) as unknown as CliActions;

function console(id: string, name: string) {
  const { net } = buildScenarioChecked(id);
  const packs = packSet(scenarioById(id).packs);
  const d = net.devices.find((x) => x.name === name)!;
  const run = (line: string) => runCommand(net, d, line, act, packs, true);
  const text = (line: string) => run(line).lines.map((l) => l.text);
  return { net, d, packs, run, text, prompt: () => prompt(d) };
}

describe('tryby i znak zachęty', () => {
  it('enable → configure terminal → interface → end', () => {
    const c = console('routing-dyn', 'R1');
    expect(c.prompt()).toBe('R1>');
    c.run('enable');
    expect(c.prompt()).toBe('R1#');
    c.run('conf t');
    expect(c.prompt()).toBe('R1(config)#');
    c.run('int GigabitEthernet0/0');
    expect(c.prompt()).toBe('R1(config-if)#');
    c.run('exit');
    expect(c.prompt()).toBe('R1(config)#');
    c.run('router ospf 1');
    expect(c.prompt()).toBe('R1(config-router)#');
    c.run('end');
    expect(c.prompt()).toBe('R1#');
    c.run('disable');
    expect(c.prompt()).toBe('R1>');
  });

  it('polecenie z innego trybu: błąd i podpowiedź, jak tam przejść', () => {
    const c = console('static', 'R1');
    const out = c.text('configure terminal');
    expect(out[0]).toBe('styl systemu Słupki |.|.|');
    expect(out).toContain('błąd: „configure terminal” działa w trybie uprzywilejowanym (#)');
    expect(out).toContain('sugestia: enable');
    expect(out.at(-1)).toBe('pomoc: ? albo help');
  });

  it('polecenie trybu (config) wpisane w podtrybie wraca do (config) i działa', () => {
    const c = console('vlan-acl', 'R1');
    c.run('enable');
    c.run('conf t');
    c.run('ip dhcp pool BIURO');
    expect(c.prompt()).toBe('R1(dhcp-config)#');
    expect(c.run('access-list 110 permit ip any any').lines.some((l) => l.kind === 'err')).toBe(false);
    expect(c.prompt()).toBe('R1(config)#');
    expect(c.d.acls?.find((a) => a.name === '110')?.entries).toHaveLength(1);
    c.run('interface g0/0');
    c.run('hostname BRZEG');
    expect(c.prompt()).toBe('BRZEG(config)#');
    // polecenie podtrybu nadal działa w podtrybie, a nieznane – błąd w bieżącym trybie
    c.run('interface g0/0');
    expect(c.text('xyz').join('\n')).toContain('nie znam polecenia');
    expect(c.prompt()).toBe('BRZEG(config-if)#');
  });

  it('show running-config tylko w trybie uprzywilejowanym', () => {
    const c = console('static', 'R1');
    expect(c.run('show running-config').error).toBe(true);
    c.run('en');
    expect(c.text('sh run')).toContain('hostname R1');
  });
});

describe('konfiguracja', () => {
  it('adres interfejsu z maską zastępuje poprzedni, no shutdown włącza', () => {
    const c = console('static', 'R1');
    ['en', 'conf t', 'int GigabitEthernet0/2', 'ip addr 10.9.9.1 255.255.255.0', 'no shut'].forEach(c.run);
    const i = c.d.ifaces.find((x) => x.name === 'GigabitEthernet0/2')!;
    expect([i.ip, i.mask, i.up]).toEqual(['10.9.9.1', '255.255.255.0', true]);
    c.run('ip address 10.9.8.1 255.255.255.252');
    expect([i.ip, i.mask]).toEqual(['10.9.8.1', '255.255.255.252']);
  });

  it('ip route z maską i trasa domyślna 0.0.0.0 0.0.0.0', () => {
    const c = console('static', 'R1');
    ['en', 'conf t', 'ip route 192.168.2.0 255.255.255.0 10.0.0.2', 'ip route 0.0.0.0 0.0.0.0 10.0.0.2'].forEach(c.run);
    expect(c.d.routes.map((r) => `${r.network}/${r.prefix}`)).toEqual(['192.168.2.0/24', '0.0.0.0/0']);
    c.run('no ip route 192.168.2.0 255.255.255.0');
    expect(c.d.routes).toHaveLength(1);
  });

  it('„do” uruchamia podgląd bez wychodzenia z konfiguracji', () => {
    const c = console('static', 'R1');
    ['en', 'conf t', 'int GigabitEthernet0/0'].forEach(c.run);
    expect(c.text('do sh ip ro').join('\n')).toContain('192.168.1.0/24');
    expect(c.prompt()).toBe('R1(config-if)#');
  });

  it('pula DHCP powstaje, gdy są sieć, brama i zakres', () => {
    const c = console('dhcp', 'R1');
    c.d.pools = [];
    ['en', 'conf t', 'ip dhcp pool LAN', 'network 192.168.10.0 255.255.255.0'].forEach(c.run);
    expect(c.d.pools).toHaveLength(0);
    c.run('default-router 192.168.10.1');
    c.run('range 192.168.10.100 192.168.10.150');
    expect(c.d.pools[0]).toMatchObject({ name: 'LAN', gateway: '192.168.10.1', start: '192.168.10.100', end: '192.168.10.150' });
    c.run('dns-server 192.168.10.10');
    expect(c.d.pools).toHaveLength(1);
    expect(c.d.pools[0].dns).toBe('192.168.10.10');
  });

  it('OSPF: maska odwrotna zamieniona na prefiks', () => {
    const c = console('routing-dyn', 'R1');
    ['en', 'conf t', 'router ospf 1', 'network 10.0.0.0 0.255.255.255 area 0'].forEach(c.run);
    expect(c.d.ospf?.networks).toEqual([{ network: '10.0.0.0', prefix: 8, area: 0 }]);
  });

  it('VLAN na przełączniku i przypisanie portu', () => {
    const c = console('vlan', 'SW1');
    ['en', 'conf t', 'vlan 10', 'name BIURO', 'exit', 'int GigabitEthernet0/1', 'sw acc vlan 10'].forEach(c.run);
    expect(c.d.vlans.find((v) => v.id === 10)?.name).toBe('BIURO');
    expect(c.d.ifaces.find((i) => i.name === 'GigabitEthernet0/1')?.vlan).toBe(10);
  });
});

describe('skróty i pomoc', () => {
  it('słowo wpisane w całości wygrywa z dłuższym (ip ≠ ipv6)', () => {
    const c = console('static', 'R1');
    ['en', 'conf t'].forEach(c.run);
    expect(c.run('ip route 192.168.2.0 255.255.255.0 10.0.0.2').error).toBeFalsy();
  });

  it('niejednoznaczny skrót – błąd z listą słów', () => {
    const c = console('static', 'R1');
    c.run('en');
    expect(c.text('c')).toContain('błąd: „c” pasuje do kilku słów: configure, copy, clear');
  });

  it('literówka – podpowiedź najbliższego polecenia', () => {
    const c = console('static', 'R1');
    ['en', 'conf t'].forEach(c.run);
    expect(c.text('hostnme X')).toContain('sugestia: czy masz na myśli „hostname”');
  });

  it('? pokazuje polecenia bieżącego trybu', () => {
    const c = console('static', 'R1');
    const out = c.text('?').join('\n');
    expect(out).toContain('enable');
    expect(out).not.toContain('configure terminal');
  });

  it('Tab uzupełnia słowa trybu', () => {
    const c = console('static', 'R1');
    c.run('en');
    expect(completeCommand(c.net, c.d, 'conf', c.packs).line).toBe('configure ');
    expect(completeCommand(c.net, c.d, 'show ip ', c.packs).options).toContain('route');
  });

  it('każde polecenie w dokumentacji ma opis', () => {
    for (const t of ['router', 'switch'] as const)
      for (const m of slupkiDocs(t, ALL_PACKS)) for (const x of m.cmds) expect(x.about.length, x.syntax).toBeGreaterThan(5);
  });
});

describe('przełącznik', () => {
  it('interface range: polecenie na każdym porcie, znak zachęty config-if-range', () => {
    const c = console('vlan', 'SW1');
    ['en', 'conf t', 'interface range g0/1 - 3, g0/5'].forEach(c.run);
    expect(c.prompt()).toBe('SW1(config-if-range)#');
    c.run('switchport access vlan 20');
    c.run('description sala 12');
    const vlan = (n: string) => c.d.ifaces.find((i) => i.name === n)!;
    expect(['GigabitEthernet0/1', 'GigabitEthernet0/2', 'GigabitEthernet0/3', 'GigabitEthernet0/5'].map((n) => vlan(n).vlan)).toEqual([20, 20, 20, 20]);
    expect(vlan('GigabitEthernet0/4').vlan).toBe(1);
    expect(vlan('GigabitEthernet0/5').desc).toBe('sala 12');
    c.run('interface GigabitEthernet0/4');
    expect(c.prompt()).toBe('SW1(config-if)#');
  });

  it('zły zakres portów – błąd', () => {
    const c = console('security', 'SW1');
    ['en', 'conf t'].forEach(c.run);
    expect(c.text('interface range g0/7 - 9')).toContain('błąd: urządzenie nie ma interfejsu „Gi0/9”');
    expect(c.prompt()).toBe('SW1(config)#');
  });

  it('switchport port-security: domyślnie 1 adres i wyłączenie portu, violation zmienia reakcję', () => {
    const c = console('security', 'SW1');
    ['en', 'conf t', 'int GigabitEthernet0/3', 'switchport port-security'].forEach(c.run);
    const p = c.d.ifaces.find((i) => i.name === 'GigabitEthernet0/3')!;
    expect([p.maxMac, p.onViolation]).toEqual([1, 'shutdown']);
    c.run('switchport port-security violation protect');
    expect(p.onViolation).toBe('drop');
  });

  it('trunk – jawny komunikat o braku obsługi', () => {
    const c = console('security', 'SW1');
    ['en', 'conf t', 'int GigabitEthernet0/1'].forEach(c.run);
    expect(c.run('switchport mode trunk').error).toBe(true);
  });

  it('show interfaces status pokazuje opis i drugą stronę kabla; opis trafia do konfiguracji', () => {
    const c = console('security', 'SW1');
    ['en', 'conf t', 'int GigabitEthernet0/8', 'description do routera', 'end'].forEach(c.run);
    const st = c.text('show interfaces status').join('\n');
    expect(st).toMatch(/Gi0\/8\s+do routera\s+aktywny\s+1 Gb\/s\s+1\s+R1 Gi0\/0/);
    expect(c.text('show running-config interface GigabitEthernet0/8')).toContain(' description do routera');
  });

  it('clear mac address-table interface czyści tylko jeden port', () => {
    const c = console('security', 'SW1');
    c.d.macTable = [
      { mac: '02:00:00:00:00:01', port: 'GigabitEthernet0/1', vlan: 1 },
      { mac: '02:00:00:00:00:02', port: 'GigabitEthernet0/2', vlan: 1 },
    ];
    ['en', 'clear mac address-table interface GigabitEthernet0/1'].forEach(c.run);
    expect(c.d.macTable.map((m) => m.port)).toEqual(['GigabitEthernet0/2']);
  });
});

describe('odpowiednik czynności z okna', () => {
  it('polecenia symulatora → Słupki', () => {
    const { d } = console('static', 'R1');
    expect(simToSlupki(d, 'interface GigabitEthernet0/0 up')).toBe('configure terminal · interface GigabitEthernet0/0 · no shutdown');
    expect(simToSlupki(d, 'route add 192.168.2.0/24 via 10.0.0.2')).toBe('configure terminal · ip route 192.168.2.0 255.255.255.0 10.0.0.2');
    expect(simToSlupki(d, 'ip add 10.1.1.1/30 dev GigabitEthernet0/2')).toBe(
      'configure terminal · interface GigabitEthernet0/2 · ip address 10.1.1.1 255.255.255.252',
    );
    expect(simToSlupki(d, 'arp flush')).toBe('clear arp-cache');
  });
});
