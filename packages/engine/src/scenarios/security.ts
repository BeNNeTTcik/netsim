// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
import { defineScenario } from './types';
import { dev, getIface } from './checks';

export default defineScenario({
  id: 'security',
  short: 'Bezpieczeństwo',
  title: 'Bezpieczeństwo w sieci lokalnej',
  level: 'zaawansowany',
  packs: ['ipv4', 'dhcp', 'security'],
  description:
    'W sieci biurowej działa fałszywy serwer DHCP, który podaje swoją bramę, pod jedno gniazdo ktoś podpiął własny przełącznik, a gniazdo dla gości jest otwarte. SW1 można zabezpieczyć mechanizmami opartymi na otwartych standardach: ochrona DHCP i weryfikacja źródła (SAVI, RFC 7039 i 7513), limit adresów MAC na porcie oraz IEEE 802.1X z EAP (RFC 3748).',

  devices: {
    SW1: {
      type: 'switch',
      x: 480,
      y: 300,
      config: `
        # konto 802.1X dla gościa
        security user add gosc Wifi2026
      `,
    },
    R1: {
      type: 'router',
      x: 640,
      y: 90,
      config: `
        ip add 192.168.1.1/24 dev GigabitEthernet0/0
        interface GigabitEthernet0/0 up
        dhcp-server add LAN net 192.168.1.0/24 gw 192.168.1.1 range 192.168.1.100-192.168.1.150
      `,
    },
    OBCY: {
      type: 'server',
      x: 850,
      y: 140,
      config: `
        ip add 192.168.1.66/24 dev GigabitEthernet0/0
        service dhcp on
        service dns off
        service http off
        service https off
        service ftp off
        service mail off
        service ntp off
        # fałszywa pula: brama wskazuje na atakującego
        dhcp-server add FALSZYWA net 192.168.1.0/24 gw 192.168.1.66 range 192.168.1.200-192.168.1.220
      `,
    },
    PC1: { type: 'pc', x: 130, y: 150, dhcp: true },
    PC2: { type: 'pc', x: 130, y: 450, dhcp: true },
    GOSC: { type: 'pc', os: 'linux', x: 130, y: 300, config: 'ip add 192.168.1.40/24 dev GigabitEthernet0/0\nroute add default via 192.168.1.1' },
    'SW-BIURKO': { type: 'switch', x: 770, y: 460 },
    PC3: { type: 'pc', x: 650, y: 520, config: 'ip add 192.168.1.31/24 dev GigabitEthernet0/0\nroute add default via 192.168.1.1' },
    PC4: { type: 'pc', x: 890, y: 520, config: 'ip add 192.168.1.32/24 dev GigabitEthernet0/0\nroute add default via 192.168.1.1' },
  },
  links: [
    ['PC1:GigabitEthernet0/0', 'SW1:GigabitEthernet0/1'],
    ['PC2:GigabitEthernet0/0', 'SW1:GigabitEthernet0/2'],
    ['SW-BIURKO:GigabitEthernet0/8', 'SW1:GigabitEthernet0/3'],
    ['GOSC:GigabitEthernet0/0', 'SW1:GigabitEthernet0/4'],
    ['OBCY:GigabitEthernet0/0', 'SW1:GigabitEthernet0/7'],
    ['R1:GigabitEthernet0/0', 'SW1:GigabitEthernet0/8'],
    ['PC3:GigabitEthernet0/0', 'SW-BIURKO:GigabitEthernet0/1'],
    ['PC4:GigabitEthernet0/0', 'SW-BIURKO:GigabitEthernet0/2'],
  ],
  zones: [
    { text: 'Fałszywy serwer DHCP', x: 744, y: 60, w: 216, h: 168, color: 'red' },
    { text: 'Gniazdo z dodatkowym przełącznikiem', x: 576, y: 384, w: 396, h: 204, color: 'violet' },
    { text: 'Gniazdo dla gości (802.1X)', x: 24, y: 228, w: 216, h: 144, color: 'amber' },
  ],

  start: 'bez-ochrony',
  variants: [
    { id: 'bez-ochrony', name: 'Bez ochrony', description: 'Atak działa: fałszywy DHCP odpowiada, obcy przełącznik i gość mają dostęp.' },
    {
      id: 'zabezpieczona',
      name: 'SW1 zabezpieczony',
      description:
        'Ochrona DHCP (zaufany tylko GigabitEthernet0/8), limit 1 MAC na GigabitEthernet0/3, 802.1X na porcie gościa. SAVI włączysz sam – GOSC ma adres statyczny i potrzebuje powiązania.',
      config: {
        SW1: `
          security dhcp-guard on
          security port GigabitEthernet0/8 trusted
          security port GigabitEthernet0/3 max-mac 1
          security port GigabitEthernet0/4 dot1x on
        `,
      },
    },
  ],

  tasks: [
    {
      text: 'Pobierz adres przez DHCP na PC1 i sprawdź bramę (ipconfig). Kto ją podał?',
      hint: 'ipconfig /renew – odpowiedź fałszywego serwera dotarła pierwsza, brama 192.168.1.66 to atakujący.',
      check: (c) => dev(c, 'PC1')?.gateway === '192.168.1.66',
    },
    {
      text: 'Włącz na SW1 ochronę DHCP i oznacz port routera (GigabitEthernet0/8) jako zaufany.',
      hint: 'SW1 (config): ip dhcp snooping · interface GigabitEthernet0/8 · ip dhcp snooping trust (albo okno SW1 → Bezpieczeństwo)',
      check: (c) => !!dev(c, 'SW1')?.security.dhcpGuard && !!getIface(dev(c, 'SW1')!, 'GigabitEthernet0/8')?.trusted,
    },
    { text: 'Pobierz adres na PC1 jeszcze raz – teraz brama to 192.168.1.1.', check: (c) => dev(c, 'PC1')?.gateway === '192.168.1.1' },
    {
      text: 'Obejrzyj tabelę powiązań IP ↔ MAC ↔ port zbudowaną z odpowiedzi DHCP.',
      hint: 'show port-security na SW1 (tryb enable)',
      check: (c) => (dev(c, 'SW1')?.bindings.length ?? 0) > 0,
    },
    {
      text: 'Ustaw na GigabitEthernet0/3 limit jednego adresu MAC, a potem wyślij ping do 192.168.1.1 z PC3 i z PC4.',
      hint: 'clear mac address-table · w config: interface GigabitEthernet0/3 · switchport port-security maximum 1 – drugi komputer za przełącznikiem SW-BIURKO zostanie zablokowany',
      check: (c) =>
        getIface(dev(c, 'SW1')!, 'GigabitEthernet0/3')?.maxMac === 1 && c.events.some((e) => e.dropped && e.notes.some((n) => n.startsWith('Limit MAC'))),
    },
    {
      text: 'Włącz 802.1X na porcie gościa (GigabitEthernet0/4), sprawdź, że GOSC nie ma dostępu, i zaloguj go kontem gosc / Wifi2026.',
      hint: 'SW1 (config): interface GigabitEthernet0/4 · dot1x port-control auto · na GOSC (Pingwinek): nmcli connection modify GigabitEthernet0/0 802-1x.eap md5 802-1x.identity gosc 802-1x.password Wifi2026, potem nmcli connection up GigabitEthernet0/0',
      check: (c) => !!getIface(dev(c, 'SW1')!, 'GigabitEthernet0/4')?.authMac,
    },
    {
      text: 'Włącz weryfikację źródła (SAVI). Dlaczego GOSC z adresem statycznym przestał działać? Dodaj mu powiązanie.',
      hint: 'SW1 (config): ip verify source · ip source binding <MAC GOSC> 192.168.1.40 interface GigabitEthernet0/4 (MAC karty GOSC pokaże na nim: ip link)',
      check: (c) => !!dev(c, 'SW1')?.security.savi && !!dev(c, 'SW1')?.bindings.some((b) => b.ip === '192.168.1.40'),
    },
  ],
});
