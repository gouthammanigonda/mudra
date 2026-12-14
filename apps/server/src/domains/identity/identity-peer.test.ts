import { describe, expect, it } from 'vitest';
import { resolveIdentityPeer } from './http-router.js';

describe('PUB-02 identity ingress peer', () => {
  it('ignores forwarding and ingress headers in direct mode', () => {
    expect(
      resolveIdentityPeer(
        '::ffff:192.0.2.1',
        ['X-Mudra-Ingress-Peer', '198.51.100.3', 'X-Forwarded-For', '203.0.113.4'],
        'direct',
      ),
    ).toBe('192.0.2.1');
  });

  it('uses one normalized peer only from loopback', () => {
    expect(
      resolveIdentityPeer(
        '127.0.0.1',
        ['X-Mudra-Ingress-Peer', '::ffff:192.0.2.2', 'X-Forwarded-For', '203.0.113.4'],
        'trusted-loopback',
      ),
    ).toBe('192.0.2.2');
    expect(
      resolveIdentityPeer(
        '127.0.0.1',
        ['x-mudra-ingress-peer', '2001:0db8::1'],
        'trusted-loopback',
      ),
    ).toBe('2001:db8::1');
  });

  it('rejects ingress claims from other socket peers', () => {
    expect(() =>
      resolveIdentityPeer(
        '192.0.2.1',
        ['X-Mudra-Ingress-Peer', '198.51.100.3'],
        'trusted-loopback',
      ),
    ).toThrow();
  });

  it.each(
    [
      [],
      ['X-Forwarded-For', '192.0.2.1'],
      ['x-mudra-ingress-peer', ''],
      ['x-mudra-ingress-peer', '192.0.2.1, 192.0.2.2'],
      ['x-mudra-ingress-peer', '192.0.2.1:443'],
      ['x-mudra-ingress-peer', 'fe80::1%eth0'],
      ['x-mudra-ingress-peer', '192.0.2.1', 'X-Mudra-Ingress-Peer', '192.0.2.2'],
    ].map((headers) => ({ headers })),
  )('rejects malformed or ambiguous claims: $headers', ({ headers }) => {
    expect(() => resolveIdentityPeer('127.0.0.1', headers, 'trusted-loopback')).toThrow();
  });
});
