import { describe, expect, it } from 'vitest';
import { embed4, extract4, inPrefix6, linkLocal, mcastMac, net6, norm6, solicitedNode } from './ipv6';

describe('ipv6', () => {
  it('normalizuje zapis zgodnie z RFC 5952', () => {
    expect(norm6('2001:0DB8:0000:0000:0000:0000:0000:0001')).toBe('2001:db8::1');
    expect(norm6('fe80:0:0:0:1:0:0:1')).toBe('fe80::1:0:0:1');
  });

  it('wylicza sieć i przynależność do prefiksu', () => {
    expect(net6('2001:db8:1:2::abcd', 64)).toBe('2001:db8:1:2::');
    expect(inPrefix6('2001:db8:1:2::1', '2001:db8:1:2::', 64)).toBe(true);
    expect(inPrefix6('2001:db8:1:3::1', '2001:db8:1:2::', 64)).toBe(false);
  });

  it('buduje adres link-local z MAC (EUI-64)', () => {
    expect(linkLocal('00:11:22:33:44:55')).toBe('fe80::211:22ff:fe33:4455');
  });

  it('wylicza adres solicited-node i MAC multicast', () => {
    expect(solicitedNode('2001:db8::abcd:1234')).toBe('ff02::1:ffcd:1234');
    expect(mcastMac('ff02::1:ffcd:1234')).toBe('33:33:FF:CD:12:34');
  });

  it('osadza i wyciąga IPv4 z prefiksu NAT64', () => {
    const a = embed4('64:ff9b::', '192.0.2.33');
    expect(extract4(a)).toBe('192.0.2.33');
  });
});
