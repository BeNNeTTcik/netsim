// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Trunk 802.1Q, podinterfejsy routera (router-on-a-stick), listy ACL i wykluczenia DHCP – od polecenia do ramek.
import { describe, expect, it } from 'vitest';
import { CliActions, prompt, runCommand } from './cli';
import { Sim } from './engine';
import { Device, Network, connect, createDevice, emptyNetwork, getIface } from './model';
import { ALL_PACKS } from './packs';

/** sieć: R1 g0/0 ─ trunk ─ SW1 g0/8 ─ trunk ─ SW2 g0/8; PC1 (VLAN 10) przy SW1, PC2 (VLAN 20) i PC3 (VLAN 10) przy SW2 */
function lab(slupki = false) {
  const net: Network = emptyNetwork();
  const R1 = createDevice(net, 'router', 0, 0, 'R1');
  const SW1 = createDevice(net, 'switch', 0, 0, 'SW1');
  const SW2 = createDevice(net, 'switch', 0, 0, 'SW2');
  const PC1 = createDevice(net, 'pc', 0, 0, 'PC1');
  const PC2 = createDevice(net, 'pc', 0, 0, 'PC2');
  const PC3 = createDevice(net, 'pc', 0, 0, 'PC3');
  for (const [a, b, ai, bi] of [
    [R1, SW1, 'GigabitEthernet0/0', 'GigabitEthernet0/1'],
    [SW1, SW2, 'GigabitEthernet0/8', 'GigabitEthernet0/8'],
    [PC1, SW1, 'GigabitEthernet0/0', 'GigabitEthernet0/2'],
    [PC2, SW2, 'GigabitEthernet0/0', 'GigabitEthernet0/2'],
    [PC3, SW2, 'GigabitEthernet0/0', 'GigabitEthernet0/3'],
  ] as const)
    expect(typeof connect(net, a.id, b.id, ai, bi)).not.toBe('string');

  const idRef = { current: 1 };
  let t = 0;
  let events: Sim['events'] = [];
  const run = (d: Device, script: string, viaSlupki = false) => {
    for (const line of script
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean)) {
      const jobs: ((s: Sim) => void)[] = [];
      const act = new Proxy({} as CliActions, {
        get: (_, k) =>
          k === 'ping'
            ? (x: Device, h: string, n: number) => jobs.push((s) => s.startPing(x, h, n))
            : k === 'dhcp'
              ? (x: Device) => jobs.push((s) => s.startDhcp(x))
              : () => {},
      });
      const r = runCommand(net, d, line, act, ALL_PACKS, viaSlupki);
      if (viaSlupki && r.lines.some((l) => l.kind === 'err')) throw new Error(`${d.name}: ${line} → ${r.lines.map((l) => l.text).join(' ')}`);
      if (r.error) throw new Error(`${d.name}: ${line} → ${r.lines.map((l) => l.text).join(' ')}`);
      if (jobs.length) {
        const s = new Sim(net, t, 0, idRef);
        s.packs = ALL_PACKS;
        jobs.forEach((j) => j(s));
        s.runAll();
        events = s.events;
        t = Math.ceil(s.endTime) + 1;
      }
    }
  };
  /** czy ping z `from` do `ip` dostał odpowiedź */
  const ping = (from: Device, ip: string) => {
    run(from, `ping ${ip} count 1`);
    return events.some((e) => e.kind === 'hop' && e.to === from.id && !e.dropped && e.frame.ip?.icmp?.type === 0 && e.frame.ip.src === ip);
  };

  if (slupki) return { net, R1, SW1, SW2, PC1, PC2, PC3, run, ping, events: () => events };
  for (const sw of [SW1, SW2])
    run(
      sw,
      `vlan add 10
       vlan add 20
       interface GigabitEthernet0/8 mode trunk`,
    );
  run(SW1, 'interface GigabitEthernet0/1 mode trunk\ninterface GigabitEthernet0/2 vlan 10');
  run(SW2, 'interface GigabitEthernet0/2 vlan 20\ninterface GigabitEthernet0/3 vlan 10');
  run(
    R1,
    `interface GigabitEthernet0/0 up
     subif add GigabitEthernet0/0.10 vlan 10
     ip add 192.168.10.1/24 dev GigabitEthernet0/0.10
     subif add GigabitEthernet0/0.20 vlan 20
     ip add 192.168.20.1/24 dev GigabitEthernet0/0.20`,
  );
  run(PC1, 'ip add 192.168.10.11/24 dev GigabitEthernet0/0\nroute add default via 192.168.10.1');
  run(PC2, 'ip add 192.168.20.12/24 dev GigabitEthernet0/0\nroute add default via 192.168.20.1');
  run(PC3, 'ip add 192.168.10.13/24 dev GigabitEthernet0/0\nroute add default via 192.168.10.1');
  return { net, R1, SW1, SW2, PC1, PC2, PC3, run, ping, events: () => events };
}

describe('trunk 802.1Q i router-on-a-stick', () => {
  it('ten sam VLAN przez dwa przełączniki i trunk', () => {
    const l = lab();
    expect(l.ping(l.PC1, '192.168.10.13')).toBe(true);
  });

  it('ramka na trunku między przełącznikami ma znacznik VLAN', () => {
    const l = lab();
    l.ping(l.PC1, '192.168.10.13');
    const onTrunk = l.events().filter((e) => e.kind === 'hop' && e.from === l.SW1.id && e.to === l.SW2.id);
    expect(onTrunk.length).toBeGreaterThan(0);
    expect(onTrunk.every((e) => e.frame.vlan === 10)).toBe(true);
  });

  it('routing między VLAN-ami przez podinterfejsy', () => {
    const l = lab();
    expect(l.ping(l.PC1, '192.168.20.12')).toBe(true);
  });

  it('VLAN usunięty z listy trunku nie przechodzi', () => {
    const l = lab();
    l.run(l.SW1, 'interface GigabitEthernet0/8 allowed 20');
    expect(l.ping(l.PC1, '192.168.10.13')).toBe(false);
    l.run(l.SW1, 'interface GigabitEthernet0/8 allowed add 10');
    expect(l.ping(l.PC1, '192.168.10.13')).toBe(true);
  });

  it('wyłączony port fizyczny wyłącza jego podinterfejsy', () => {
    const l = lab();
    l.run(l.R1, 'interface GigabitEthernet0/0 down');
    expect(l.ping(l.PC1, '192.168.20.12')).toBe(false);
  });

  it('podinterfejs bez VLAN-u nie wysyła ramek', () => {
    const l = lab();
    l.run(l.R1, 'subif add GigabitEthernet0/0.30\nip add 192.168.30.1/24 dev GigabitEthernet0/0.30');
    expect(getIface(l.R1, 'GigabitEthernet0/0.30')?.dot1q).toBeUndefined();
    expect(runCommand(l.net, l.R1, 'subif vlan GigabitEthernet0/0.30 10', {} as CliActions, ALL_PACKS).error).toBe(true);
  });

  it('konfiguracja zapisuje trunk i podinterfejsy', () => {
    const l = lab();
    l.run(l.SW1, 'interface GigabitEthernet0/8 allowed 10,20\ninterface GigabitEthernet0/8 native 99');
    const sw = runCommand(l.net, l.SW1, 'show config', {} as CliActions, ALL_PACKS).lines.map((x) => x.text);
    expect(sw).toContain('interface GigabitEthernet0/8 mode trunk');
    expect(sw).toContain('interface GigabitEthernet0/8 allowed 10,20');
    expect(sw).toContain('interface GigabitEthernet0/8 native 99');
    const r = runCommand(l.net, l.R1, 'show config', {} as CliActions, ALL_PACKS).lines.map((x) => x.text);
    expect(r).toContain('subif add GigabitEthernet0/0.10 vlan 10');
  });
});

describe('listy ACL', () => {
  it('VLAN 10 nie zaczyna połączeń do VLAN 20, a odpowiedzi przechodzą (established)', () => {
    const l = lab();
    l.run(
      l.R1,
      `acl create OD10 extended
       acl rule OD10 deny icmp 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255 echo
       acl rule OD10 permit ip any any
       acl apply GigabitEthernet0/0.10 OD10 in`,
    );
    expect(l.ping(l.PC1, '192.168.20.12')).toBe(false);
    expect(l.ping(l.PC2, '192.168.10.11')).toBe(true);
    const shown = runCommand(l.net, l.R1, 'show acl', {} as CliActions, ALL_PACKS).lines.map((x) => x.text);
    expect(shown.join('\n')).toMatch(/deny icmp 192\.168\.10\.0 0\.0\.0\.255 192\.168\.20\.0 0\.0\.0\.255 echo \(trafień: 1\)/);
  });

  it('lista standardowa numerowana i niewidoczne deny any', () => {
    const l = lab();
    l.run(l.R1, 'acl rule 5 permit host 192.168.20.12\nacl apply GigabitEthernet0/0.10 5 out');
    expect(l.ping(l.PC2, '192.168.10.11')).toBe(true);
    // PC3 (VLAN 10) do PC2: odpowiedź od PC2 przechodzi (źródło zgodne), echo od PC1 do bramy – nie dotyczy (inny kierunek)
    l.run(l.R1, 'acl unapply GigabitEthernet0/0.10 out\nacl rule 6 permit host 192.168.30.5\nacl apply GigabitEthernet0/0.10 6 out');
    expect(l.ping(l.PC2, '192.168.10.11')).toBe(false);
  });

  it('błędna reguła daje komunikat po polsku', () => {
    const l = lab();
    const r = runCommand(l.net, l.R1, 'acl rule 101 deny tcp 10.0.0.0', {} as CliActions, ALL_PACKS);
    expect(r.error).toBe(true);
    expect(r.lines[0].text).toMatch(/^błąd: /);
  });
});

describe('wykluczenia DHCP', () => {
  it('serwer pomija wykluczone adresy', () => {
    const l = lab();
    l.run(
      l.R1,
      `dhcp-server add V10 net 192.168.10.0/24 gw 192.168.10.1 range 192.168.10.1-192.168.10.199
       dhcp-server exclude 192.168.10.1 192.168.10.99`,
    );
    l.run(l.PC3, 'dhcp-client start');
    expect(l.PC3.ifaces[0].ip).toBe('192.168.10.100');
    const cfg = runCommand(l.net, l.R1, 'show config', {} as CliActions, ALL_PACKS).lines.map((x) => x.text);
    expect(cfg).toContain('dhcp-server exclude 192.168.10.1 192.168.10.99');
  });
});

describe('Słupki: ćwiczenie „router-on-a-stick + ACL + DHCP”', () => {
  const cfg = (l: ReturnType<typeof lab>) => {
    const sl = (d: Device, script: string) => l.run(d, script, true);
    for (const sw of [l.SW1, l.SW2])
      sl(
        sw,
        'enable\nconf t\nvlan 10\nname BIURO\nvlan 20\nname GOSCIE\nexit\ninterface g0/8\nswitchport mode trunk\nswitchport trunk allowed vlan 10,20\nend',
      );
    sl(l.SW1, 'conf t\ninterface g0/1\nswitchport mode trunk\ninterface g0/2\nswitchport mode access\nswitchport access vlan 10\nend');
    sl(l.SW2, 'conf t\ninterface g0/2\nswitchport access vlan 20\ninterface g0/3\nswitchport access vlan 10\nend');
    sl(
      l.R1,
      [
        'enable',
        'conf t',
        'interface g0/0',
        'no shutdown',
        'interface g0/0.10',
        'encapsulation dot1Q 10',
        'ip address 192.168.10.1 255.255.255.0',
        'ip access-group VLAN10-IN in',
        'interface g0/0.20',
        'encapsulation dot1Q 20',
        'ip address 192.168.20.1 255.255.255.0',
        'exit',
        'ip dhcp excluded-address 192.168.10.1 192.168.10.99',
        'ip dhcp excluded-address 192.168.10.200 192.168.10.254',
        'ip dhcp pool V10',
        'network 192.168.10.0 255.255.255.0',
        'default-router 192.168.10.1',
        'exit',
        'ip access-list extended VLAN10-IN',
        'deny ip 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255 ',
        'permit ip any any',
        'end',
      ].join('\n'),
    );
  };

  it('znak zachęty podinterfejsu i listy nazwanej', () => {
    const l = lab(true);
    l.run(l.R1, 'enable\nconf t\ninterface g0/0.10', true);
    expect(prompt(l.R1)).toBe('R1(config-subif)#');
    l.run(l.R1, 'exit\nip access-list standard ZARZAD', true);
    expect(prompt(l.R1)).toBe('R1(config-std-nacl)#');
    l.run(l.R1, 'exit\nip access-list extended GOSCIE', true);
    expect(prompt(l.R1)).toBe('R1(config-ext-nacl)#');
  });

  it('pełna konfiguracja: DHCP z wykluczeniami, routing między VLAN-ami, ACL', () => {
    const l = lab(true);
    cfg(l);
    l.run(l.PC3, 'dhcp-client start');
    expect(l.PC3.ifaces[0].ip).toBe('192.168.10.100');
    l.run(l.PC2, 'ip add 192.168.20.12/24 dev GigabitEthernet0/0\nroute add default via 192.168.20.1');
    expect(l.ping(l.PC3, '192.168.20.12')).toBe(false);
    const run = runCommand(l.net, l.R1, 'show running-config', {} as CliActions, ALL_PACKS, true).lines.map((x) => x.text);
    for (const line of [
      'interface GigabitEthernet0/0.10',
      ' encapsulation dot1Q 10',
      ' ip access-group VLAN10-IN in',
      'ip dhcp excluded-address 192.168.10.1 192.168.10.99',
      'ip access-list extended VLAN10-IN',
      ' deny ip 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255',
    ])
      expect(run).toContain(line);
    const sw = runCommand(l.net, l.SW1, 'show running-config', {} as CliActions, ALL_PACKS, true).lines.map((x) => x.text);
    expect(sw).toContain(' switchport trunk allowed vlan 10,20');
    const tr = runCommand(l.net, l.SW1, 'show interfaces trunk', {} as CliActions, ALL_PACKS, true).lines.map((x) => x.text);
    expect(tr.join('\n')).toMatch(/GigabitEthernet0\/8 .*10,20/);
  });

  it('lista numerowana i jej usunięcie', () => {
    const l = lab(true);
    l.run(l.R1, 'enable\nconf t\naccess-list 110 deny icmp any any echo\naccess-list 110 permit ip any any', true);
    expect(l.R1.acls?.[0].entries).toHaveLength(2);
    l.run(l.R1, 'no access-list 110', true);
    expect(l.R1.acls).toHaveLength(0);
  });
});
