import { describe, expect, it } from 'vitest';
import { addressKey, nameFor, servedBy, type ServedName } from './proxyNames';

const names: ServedName[] = [
  { host: 'media.home.arpa', targets: ['192.168.1.20:8096'], proxy: 'Caddy' },
  { host: 'nas.home.arpa', targets: ['https://192.168.1.5:5001'], proxy: 'Caddy' },
];

describe('names served by a reverse proxy', () => {
  it('compares addresses by host and port', () => {
    expect(addressKey('http://192.168.1.20:8096/web/')).toBe('192.168.1.20:8096');
    expect(addressKey('192.168.1.20')).toBe('192.168.1.20:80');
    expect(addressKey('https://NAS.lan')).toBe('nas.lan:443');
    expect(addressKey('ftp://nas')).toBeUndefined();
  });
  it('finds the proxy serving an address', () => {
    expect(servedBy('https://media.home.arpa/web', names)).toBe('Caddy');
    expect(servedBy('https://other.home.arpa', names)).toBeUndefined();
  });
  it('finds the name leading to a local address', () => {
    expect(nameFor('http://192.168.1.20:8096', names)?.host).toBe('media.home.arpa');
    expect(nameFor('https://192.168.1.5:5001/', names)?.host).toBe('nas.home.arpa');
    expect(nameFor('http://192.168.1.5:5000', names)).toBeUndefined();
  });
});
