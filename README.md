# netsim

Symulator sieci komputerowych do nauki: buduj topologie, konfiguruj urządzenia poleceniami w stylu Okienek i Pingwinka i języka routera, oglądaj ruch (ARP, ICMP, DHCP, DNS, TCP/UDP, RIP, OSPF, NAT, IPv6…) na diagramie sekwencji.

## Uruchomienie

```bash
npm ci
npm run dev        # http://localhost:5173
```

| Parametr | Przykład | Znaczenie |
|---|---|---|
| `scenario` | `?scenario=dhcp` | scenariusz startowy |
| `scenarios` | `?scenarios=ipv6,dual` | dodatkowe scenariusze na pasku |
| `variant` | `?variant=start` | stan początkowy scenariusza |
| `lock` | `?lock` | ukrywa wybór scenariusza |
| `tasks` | `?tasks` | pokazuje listę zadań |

## Rozwój

Architektura, polecenia i zasady pracy: [AGENTS.md](AGENTS.md). Polecenia terminala symulatora: [docs/cli.md](docs/cli.md).

```bash
npm run verify     # pełna weryfikacja (to samo co CI)
npm run test:e2e   # testy w przeglądarce (Playwright)
```

## Licencja

© 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone – szczegóły w pliku [LICENSE](LICENSE).
Z aplikacji pod oficjalnym adresem [netsimlab.pl](https://netsimlab.pl) każdy może korzystać bezpłatnie, także do nauki i prowadzenia zajęć.
Kod źródłowy w tym repozytorium wolno oglądać, ale nie wolno go kopiować, zmieniać ani rozpowszechniać bez zgody autora.

**License (English).** © 2026 Mateusz Dampc. All rights reserved – see [LICENSE](LICENSE) for details.
Anyone may use the application at its official address [netsimlab.pl](https://netsimlab.pl) free of charge, including for learning and teaching.
You may view the source code in this repository, but you may not copy, modify or distribute it without the author's permission.
