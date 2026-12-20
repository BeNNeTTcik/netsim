// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
import { defineScenario } from './types';
import { dev, getIface, icmpArrived, REPLY, TIMEX } from './checks';

export default defineScenario({
  id: 'routing',
  base: true,
  short: 'Router',
  title: 'Dwie sieci i router',
  level: 'podstawowy',
  packs: ['ipv4', 'print'],
  description:
    'Router łączy sieci 192.168.1.0/24 i 192.168.2.0/24. Prześledź, jak router zmienia adresy MAC w ramce, zmniejsza TTL, a adresy IP zostawia bez zmian.',

  devices: {
    R1: {
      type: 'router',
      x: 480,
      y: 290,
      config: `
        ip add 192.168.1.1/24 dev GigabitEthernet0/0
        ip add 192.168.2.1/24 dev GigabitEthernet0/1
      `,
    },
    SW1: { type: 'switch', x: 250, y: 290 },
    SW2: { type: 'switch', x: 710, y: 290 },
    PC1: { type: 'pc', x: 90, y: 140, config: 'ip add 192.168.1.10/24 dev GigabitEthernet0/0\nroute add default via 192.168.1.1' },
    PC2: { type: 'pc', x: 90, y: 440, config: 'ip add 192.168.1.11/24 dev GigabitEthernet0/0\nroute add default via 192.168.1.1' },
    PC3: { type: 'pc', x: 870, y: 140, config: 'ip add 192.168.2.10/24 dev GigabitEthernet0/0\nroute add default via 192.168.2.1' },
    DRUK1: { type: 'printer', x: 870, y: 440, config: 'ip add 192.168.2.50/24 dev GigabitEthernet0/0\nroute add default via 192.168.2.1' },
  },
  links: [
    ['PC1:GigabitEthernet0/0', 'SW1:GigabitEthernet0/1'],
    ['PC2:GigabitEthernet0/0', 'SW1:GigabitEthernet0/2'],
    ['SW1:GigabitEthernet0/8', 'R1:GigabitEthernet0/0'],
    ['R1:GigabitEthernet0/1', 'SW2:GigabitEthernet0/8'],
    ['PC3:GigabitEthernet0/0', 'SW2:GigabitEthernet0/1'],
    ['DRUK1:GigabitEthernet0/0', 'SW2:GigabitEthernet0/2'],
  ],
  zones: [
    { text: 'Sieć A · 192.168.1.0/24', x: 12, y: 72, w: 324, h: 468, color: 'blue' },
    { text: 'Sieć B · 192.168.2.0/24', x: 624, y: 72, w: 336, h: 468, color: 'green' },
  ],

  start: 'wylaczone',
  variants: [
    {
      id: 'wylaczone',
      name: 'Interfejsy routera wyłączone',
      description: 'Adresy są nadane, ale GigabitEthernet0/0 i GigabitEthernet0/1 na R1 trzeba włączyć.',
    },
    {
      id: 'gotowa',
      name: 'Router działa',
      description: 'Interfejsy R1 są włączone – ping między sieciami działa od razu.',
      config: {
        R1: `
          interface GigabitEthernet0/0 up
          interface GigabitEthernet0/1 up
        `,
      },
    },
  ],

  tasks: [
    {
      text: 'Włącz interfejsy GigabitEthernet0/0 i GigabitEthernet0/1 routera R1.',
      hint: 'R1 → okno Interfejsy, albo terminal R1: enable · configure terminal · interface GigabitEthernet0/0 · no shutdown (i tak samo GigabitEthernet0/1)',
      check: (c) => !!dev(c, 'R1') && ['GigabitEthernet0/0', 'GigabitEthernet0/1'].every((n) => getIface(dev(c, 'R1')!, n)?.up),
    },
    {
      text: 'Wyślij ping z PC1 do PC3 (192.168.2.10).',
      hint: 'Kliknij zdarzenie na routerze i porównaj adresy MAC ramki przed i za routerem.',
      check: (c) => icmpArrived(c, 'PC1', '192.168.2.10', REPLY),
    },
    {
      text: 'Wykonaj trace z PC1 do PC3 i znajdź komunikat Time Exceeded od routera.',
      hint: 'Terminal PC1: tracert 192.168.2.10',
      check: (c) => icmpArrived(c, 'PC1', '192.168.1.1', TIMEX),
    },
    {
      text: 'Wydrukuj dokument z PC2 na drukarce w drugiej sieci.',
      hint: 'Okno PC2 → Narzędzia → Drukuj, adres drukarki 192.168.2.50',
      check: (c) => (dev(c, 'DRUK1')?.jobs.length ?? 0) > 0,
    },
    { text: 'Usuń bramę na PC3 (route delete 0.0.0.0) i spróbuj pingu z PC1. Gdzie i dlaczego pakiet ginie?' },
  ],
});
