// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
import { defineScenario } from './types';
import { arrived } from './checks';

export default defineScenario({
  id: 'transport',
  short: 'TCP i UDP',
  title: 'Transport: TCP i UDP',
  level: 'średni',
  packs: ['ipv4', 'transport'],
  description:
    'Komputery wysyłają te same dane do serwera raz przez TCP, raz przez UDP (usługa Discard, port 9). Między routerami jest łącze, na którym można ustawić gubienie ramek. Na liście zdarzeń i na diagramie sekwencji widać uzgadnianie, numery sekwencyjne, okno, potwierdzenia i retransmisje – albo ich brak w UDP.',

  devices: {
    SRV1: {
      type: 'server',
      x: 880,
      y: 150,
      config: `
        ip add 192.168.2.10/24 dev GigabitEthernet0/0
        route add default via 192.168.2.1
        # tylko odbiornik danych testowych
        service dns off
        service http off
        service https off
        service ftp off
        service mail off
        service ntp off
        service discard on
      `,
    },
    R1: {
      type: 'router',
      x: 380,
      y: 290,
      config: `
        ip add 192.168.1.1/24 dev GigabitEthernet0/0
        ip add 10.0.0.1/30 dev GigabitEthernet0/1
        interface GigabitEthernet0/0 up
        interface GigabitEthernet0/1 up
        route add 192.168.2.0/24 via 10.0.0.2
      `,
    },
    R2: {
      type: 'router',
      x: 600,
      y: 290,
      config: `
        ip add 10.0.0.2/30 dev GigabitEthernet0/0
        ip add 192.168.2.1/24 dev GigabitEthernet0/1
        interface GigabitEthernet0/0 up
        interface GigabitEthernet0/1 up
        route add 192.168.1.0/24 via 10.0.0.1
      `,
    },
    SW1: { type: 'switch', x: 200, y: 290 },
    SW2: { type: 'switch', x: 780, y: 290 },
    PC1: {
      type: 'pc',
      os: 'linux',
      x: 80,
      y: 150,
      config: `
        ip add 192.168.1.10/24 dev GigabitEthernet0/0
        route add default via 192.168.1.1
        # rozgrzewka: tablice ARP wypełnione, więc na liście zdarzeń zostaje sam transport
        ping 192.168.2.10 count 1
      `,
    },
    PC2: {
      type: 'pc',
      x: 80,
      y: 440,
      config: `
        ip add 192.168.1.11/24 dev GigabitEthernet0/0
        route add default via 192.168.1.1
        ping 192.168.2.10 count 1
      `,
    },
  },
  links: [
    ['PC1:GigabitEthernet0/0', 'SW1:GigabitEthernet0/1'],
    ['PC2:GigabitEthernet0/0', 'SW1:GigabitEthernet0/2'],
    ['SW1:GigabitEthernet0/8', 'R1:GigabitEthernet0/0'],
    ['R1:GigabitEthernet0/1', 'R2:GigabitEthernet0/0'],
    ['R2:GigabitEthernet0/1', 'SW2:GigabitEthernet0/8'],
    ['SRV1:GigabitEthernet0/0', 'SW2:GigabitEthernet0/1'],
  ],
  zones: [
    { text: 'Klienci · 192.168.1.0/24', x: 0, y: 72, w: 300, h: 468, color: 'blue' },
    { text: 'Łącze między routerami', x: 324, y: 216, w: 336, h: 150, color: 'amber' },
    { text: 'Serwer · 192.168.2.0/24', x: 696, y: 72, w: 276, h: 300, color: 'green' },
  ],

  start: 'bez-strat',
  variants: [
    { id: 'bez-strat', name: 'Łącze bez strat', description: 'Wszystkie ramki docierają – porównaj sam przebieg TCP i UDP.' },
    {
      id: 'straty',
      name: 'Łącze gubi 20% ramek',
      description: 'Co piąta ramka (średnio) ginie między R1 a R2. TCP retransmituje zgubione segmenty, UDP po prostu je traci.',
      config: { R1: 'interface GigabitEthernet0/1 loss 20' },
    },
    {
      id: 'straty-duze',
      name: 'Bardzo słabe łącze (50%)',
      description: 'Połowa ramek ginie – TCP wydłuża RTO i ponawia, aż w końcu może zerwać połączenie.',
      config: { R1: 'interface GigabitEthernet0/1 loss 50' },
    },
  ],

  tasks: [
    {
      text: 'Wyślij 4000 B przez TCP z PC1 do serwera i znajdź na liście zdarzeń uzgadnianie, segmenty z danymi i potwierdzenia.',
      hint: 'Terminal PC1 (Pingwinek): head -c 4000 /dev/zero | nc 192.168.2.10 9 (albo okno PC1 → Narzędzia)',
      check: (c) => arrived(c, 'SRV1', (e) => !!e.frame.ip?.tcp && e.frame.ip.tcp.dstPort === 9 && e.frame.ip.tcp.len > 0),
    },
    {
      text: 'Wyślij to samo przez UDP. Ile pakietów i ile bajtów nagłówków transportowych potrzebował każdy protokół?',
      hint: 'head -c 4000 /dev/zero | nc -u 192.168.2.10 9 – policz wiersze TCP i UDP na liście zdarzeń (każdy segment TCP ma 20 B nagłówka, datagram UDP – 8 B).',
      check: (c) => arrived(c, 'SRV1', (e) => !!e.frame.ip?.udp?.data),
    },
    {
      text: 'Wyślij datagram UDP na port 5000. Jak serwer informuje, że nic tam nie nasłuchuje? A jak robi to TCP (nc 192.168.2.10 5000)?',
      hint: 'UDP: ICMP Port Unreachable, TCP: segment RST.',
      check: (c) => arrived(c, 'PC1', (e) => e.frame.ip?.icmp?.type === 3 && e.frame.ip.icmp.code === 3),
    },
    {
      text: 'Ustaw utratę 20% ramek na łączu R1 – R2 (albo wybierz wariant „Łącze gubi 20% ramek”).',
      hint: 'Terminal R1 (config): interface GigabitEthernet0/1, potem loss 20',
      check: (c) => c.net.links.some((l) => (l.loss ?? 0) > 0),
    },
    {
      text: 'Powtórz wysyłanie przez TCP i UDP. Ile datagramów UDP dotarło? Jak TCP odzyskał zgubione segmenty – po upływie RTO czy po trzech duplikatach ACK?',
      check: (c) => c.events.some((e) => !!e.frame.ip?.tcp?.retx),
    },
    { text: 'Dlaczego DNS, DHCP i NTP używają UDP, a WWW, poczta i FTP – TCP?' },
  ],
});
