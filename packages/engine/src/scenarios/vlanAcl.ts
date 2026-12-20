// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
import { defineScenario } from './types';
import { dev, getIface, icmpArrived, portOf, REPLY } from './checks';

export default defineScenario({
  id: 'vlan-acl',
  short: 'VLAN + ACL',
  title: 'Router-on-a-stick, DHCP i listy ACL',
  level: 'zaawansowany',
  packs: ['ipv4', 'vlan', 'dhcp', 'acl'],
  description:
    'Dwa VLAN-y w dwóch przełącznikach, jeden kabel do routera. Trunk 802.1Q niesie oba VLAN-y, podinterfejsy R1 są bramami, R1 wydaje adresy z DHCP, a lista ACL nie pozwala gościom zaczynać połączeń do biura.',

  devices: {
    R1: { type: 'router', x: 480, y: 90 },
    SW1: { type: 'switch', x: 300, y: 290 },
    SW2: { type: 'switch', x: 660, y: 290 },
    PC1: { type: 'pc', x: 140, y: 470, dhcp: true },
    PC2: { type: 'pc', x: 420, y: 470, dhcp: true },
    PC3: { type: 'pc', x: 560, y: 470, dhcp: true },
    PC4: { type: 'pc', x: 820, y: 470, dhcp: true },
  },
  links: [
    ['R1:GigabitEthernet0/0', 'SW1:GigabitEthernet0/8'],
    ['SW1:GigabitEthernet0/7', 'SW2:GigabitEthernet0/7'],
    ['PC1:GigabitEthernet0/0', 'SW1:GigabitEthernet0/1'],
    ['PC2:GigabitEthernet0/0', 'SW1:GigabitEthernet0/2'],
    ['PC3:GigabitEthernet0/0', 'SW2:GigabitEthernet0/1'],
    ['PC4:GigabitEthernet0/0', 'SW2:GigabitEthernet0/2'],
  ],
  zones: [{ text: 'BIURO = VLAN 10 · 192.168.10.0/24   GOSCIE = VLAN 20 · 192.168.20.0/24', x: 60, y: 400, w: 840, h: 150, color: 'blue' }],

  start: 'vlany',
  variants: [
    {
      id: 'vlany',
      name: 'VLAN-y bez trunku',
      description: 'Porty dostępowe gotowe, trunk i router do zrobienia.',
      config: {
        SW1: `
          vlan add 10 name BIURO
          vlan add 20 name GOSCIE
          interface GigabitEthernet0/1 vlan 10
          interface GigabitEthernet0/2 vlan 20
        `,
        SW2: `
          vlan add 10 name BIURO
          vlan add 20 name GOSCIE
          interface GigabitEthernet0/1 vlan 10
          interface GigabitEthernet0/2 vlan 20
        `,
      },
    },
    {
      id: 'gotowa',
      name: 'Rozwiązanie',
      description: 'Trunk, podinterfejsy, DHCP i ACL.',
      config: {
        SW1: `
          vlan add 10 name BIURO
          vlan add 20 name GOSCIE
          interface GigabitEthernet0/1 vlan 10
          interface GigabitEthernet0/2 vlan 20
          interface GigabitEthernet0/7 mode trunk
          interface GigabitEthernet0/7 allowed 10,20
          interface GigabitEthernet0/8 mode trunk
          interface GigabitEthernet0/8 allowed 10,20
        `,
        SW2: `
          vlan add 10 name BIURO
          vlan add 20 name GOSCIE
          interface GigabitEthernet0/1 vlan 10
          interface GigabitEthernet0/2 vlan 20
          interface GigabitEthernet0/7 mode trunk
          interface GigabitEthernet0/7 allowed 10,20
        `,
        R1: `
          interface GigabitEthernet0/0 up
          subif add GigabitEthernet0/0.10 vlan 10
          ip add 192.168.10.1/24 dev GigabitEthernet0/0.10
          subif add GigabitEthernet0/0.20 vlan 20
          ip add 192.168.20.1/24 dev GigabitEthernet0/0.20
          dhcp-server exclude 192.168.10.1 192.168.10.99
          dhcp-server exclude 192.168.20.1 192.168.20.99
          dhcp-server add BIURO net 192.168.10.0/24 gw 192.168.10.1 range 192.168.10.1-192.168.10.199
          dhcp-server add GOSCIE net 192.168.20.0/24 gw 192.168.20.1 range 192.168.20.1-192.168.20.199
          acl create GOSCIE-IN extended
          acl rule GOSCIE-IN permit tcp 192.168.20.0 0.0.0.255 192.168.10.0 0.0.0.255 established
          acl rule GOSCIE-IN permit icmp 192.168.20.0 0.0.0.255 192.168.10.0 0.0.0.255 echo-reply
          acl rule GOSCIE-IN deny ip 192.168.20.0 0.0.0.255 192.168.10.0 0.0.0.255
          acl rule GOSCIE-IN permit ip any any
          acl apply GigabitEthernet0/0.20 GOSCIE-IN in
        `,
        PC1: 'dhcp-client start',
        PC2: 'dhcp-client start',
        PC3: 'dhcp-client start',
        PC4: 'dhcp-client start',
      },
    },
  ],

  tasks: [
    {
      text: 'Połącz SW1 i SW2 trunkiem 802.1Q (porty g0/7) i przepuść przez niego tylko VLAN 10 i 20.',
      hint: 'Na obu przełącznikach: interface g0/7 · switchport mode trunk · switchport trunk allowed vlan 10,20',
      check: (c) =>
        ['SW1', 'SW2'].every((s) => {
          const i = dev(c, s) && getIface(dev(c, s)!, 'GigabitEthernet0/7');
          return i?.mode === 'trunk' && !!i.allowed && i.allowed.join(',') === '10,20';
        }),
    },
    {
      text: 'Ustaw trunk także na SW1 g0/8 (do routera) i utwórz na R1 podinterfejsy g0/0.10 i g0/0.20 z bramami .1.',
      hint: 'SW1: interface g0/8 · switchport mode trunk. R1: interface g0/0 · no shutdown · interface g0/0.10 · encapsulation dot1Q 10 · ip address 192.168.10.1 255.255.255.0 (i tak samo .20)',
      check: (c) => {
        const r = dev(c, 'R1');
        const ok = (n: string, v: number, ip: string) => {
          const i = r && getIface(r, n);
          return i?.dot1q === v && i.ip === ip;
        };
        return (
          getIface(dev(c, 'SW1')!, 'GigabitEthernet0/8')?.mode === 'trunk' &&
          ok('GigabitEthernet0/0.10', 10, '192.168.10.1') &&
          ok('GigabitEthernet0/0.20', 20, '192.168.20.1')
        );
      },
    },
    {
      text: 'Na R1 utwórz pule DHCP dla obu VLAN-ów. Klienci mają dostać adresy od .100 do .199.',
      hint: 'ip dhcp excluded-address 192.168.10.1 192.168.10.99 · ip dhcp excluded-address 192.168.10.200 192.168.10.254 · ip dhcp pool BIURO · network 192.168.10.0 255.255.255.0 · default-router 192.168.10.1 (tak samo GOSCIE)',
      check: (c) => ['PC1', 'PC2', 'PC3', 'PC4'].every((n) => /^192\.168\.(10|20)\.1\d\d$/.test(dev(c, n)?.ifaces[0].ip ?? '')),
    },
    {
      text: 'Sprawdź routing między VLAN-ami: ping z PC1 (BIURO) do PC4 (GOSCIE) działa.',
      check: (c) => {
        const ip = dev(c, 'PC4')?.ifaces[0].ip;
        return !!ip && icmpArrived(c, 'PC1', ip, REPLY);
      },
    },
    {
      text: 'Lista ACL na g0/0.20 (in): goście nie zaczynają połączeń do biura, ale odpowiedzi do biura przechodzą.',
      hint: 'ip access-list extended GOSCIE-IN · permit icmp 192.168.20.0 0.0.0.255 192.168.10.0 0.0.0.255 echo-reply · deny ip 192.168.20.0 0.0.0.255 192.168.10.0 0.0.0.255 · permit ip any any; potem interface g0/0.20 · ip access-group GOSCIE-IN in',
      check: (c) => {
        const r = dev(c, 'R1');
        const sub = r && getIface(r, 'GigabitEthernet0/0.20');
        const acl = sub?.aclIn && r?.acls?.find((a) => a.name === sub.aclIn);
        return !!acl && acl.entries.some((e) => e.action === 'deny' && e.hits > 0) && portOf(c, 'SW2', 'PC4')?.vlan === 20;
      },
    },
    { text: 'Ping z PC4 do PC1 nie działa, a z PC1 do PC4 – działa. Która reguła listy to robi? Sprawdź: show access-lists.' },
  ],
});
