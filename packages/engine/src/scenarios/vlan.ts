// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
import { defineScenario } from './types';
import { dev, icmpArrived, portOf, REPLY } from './checks';

export default defineScenario({
  id: 'vlan',
  short: 'VLAN',
  title: 'VLAN-y: izolacja w jednym przełączniku',
  level: 'zaawansowany',
  packs: ['ipv4', 'vlan'],
  description: 'Cztery komputery w tej samej podsieci IP, w jednym przełączniku. Po podziale na dwa VLAN-y rozgłoszenia ARP nie przechodzą już między grupami.',

  devices: {
    SW1: { type: 'switch', x: 480, y: 290 },
    PC1: { type: 'pc', x: 200, y: 130, config: 'ip add 192.168.1.11/24 dev GigabitEthernet0/0' },
    PC2: { type: 'pc', x: 200, y: 450, config: 'ip add 192.168.1.12/24 dev GigabitEthernet0/0' },
    PC3: { type: 'pc', x: 760, y: 130, config: 'ip add 192.168.1.13/24 dev GigabitEthernet0/0' },
    PC4: { type: 'pc', x: 760, y: 450, config: 'ip add 192.168.1.14/24 dev GigabitEthernet0/0' },
  },
  links: [
    ['PC1:GigabitEthernet0/0', 'SW1:GigabitEthernet0/1'],
    ['PC2:GigabitEthernet0/0', 'SW1:GigabitEthernet0/2'],
    ['PC3:GigabitEthernet0/0', 'SW1:GigabitEthernet0/3'],
    ['PC4:GigabitEthernet0/0', 'SW1:GigabitEthernet0/4'],
  ],

  start: 'bez-vlan',
  variants: [
    { id: 'bez-vlan', name: 'Bez VLAN-ów', description: 'Wszystkie porty w domyślnym VLAN-ie 1 – każdy widzi każdego.' },
    {
      id: 'gotowa',
      name: 'VLAN 10 i 20',
      description: 'PC1 i PC2 w VLAN 10 (BIURO), PC3 i PC4 w VLAN 20 (GOSCIE).',
      config: {
        SW1: `
          vlan add 10 name BIURO
          vlan add 20 name GOSCIE
          interface GigabitEthernet0/1 vlan 10
          interface GigabitEthernet0/2 vlan 10
          interface GigabitEthernet0/3 vlan 20
          interface GigabitEthernet0/4 vlan 20
        `,
      },
    },
  ],

  tasks: [
    {
      text: 'Utwórz VLAN 10 (BIURO) i VLAN 20 (GOSCIE) na SW1.',
      hint: 'SW1 (config): vlan 10 · name BIURO, potem vlan 20 · name GOSCIE',
      check: (c) => [10, 20].every((v) => dev(c, 'SW1')?.vlans.some((x) => x.id === v)),
    },
    {
      text: 'Przypisz porty PC1 i PC2 do VLAN 10, a PC3 i PC4 do VLAN 20.',
      hint: 'SW1 (config): interface GigabitEthernet0/1 · switchport access vlan 10 … albo okno Porty',
      check: (c) =>
        portOf(c, 'SW1', 'PC1')?.vlan === 10 &&
        portOf(c, 'SW1', 'PC2')?.vlan === 10 &&
        portOf(c, 'SW1', 'PC3')?.vlan === 20 &&
        portOf(c, 'SW1', 'PC4')?.vlan === 20,
    },
    { text: 'Ping z PC1 do PC2 (ten sam VLAN) działa.', check: (c) => icmpArrived(c, 'PC1', '192.168.1.12', REPLY) && portOf(c, 'SW1', 'PC1')?.vlan === 10 },
    { text: 'Ping z PC1 do PC3 nie działa. Na którym etapie się zatrzymuje? Przejrzyj notatki przełącznika.' },
    { text: 'Co trzeba by dodać, żeby VLAN-y mogły się komunikować? (podpowiedź: routing między sieciami)' },
  ],
});
