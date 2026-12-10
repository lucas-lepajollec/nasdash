import { describe, expect, it } from 'vitest';
import { caddyBlocks, cleanDomain, configText, labelOf, nameTaken, npmFields, pendingNames, targetUrl, traefikYaml, usualDomain, type PendingName } from './names';

const media: PendingName = { id: 'a', host: 'media.home.arpa', target: 'http://192.168.1.20:8096', service: 'Jellyfin' };
const nas: PendingName = { id: 'b', host: 'nas.home.arpa', target: 'https://192.168.1.5:5001' };

describe('names waiting for the proxy', () => {
  it('keeps only valid saved names', () => {
    expect(pendingNames([media, { id: 'x', host: 'bad name', target: 'http://a' }, { id: 'y', host: 'ok.example', target: 'ftp://a' }, null, 'text'])).toEqual([media]);
    expect(pendingNames('nope')).toEqual([]);
  });
  it('reads the address to send to, without its path', () => {
    expect(targetUrl('192.168.1.20:8096')).toBe('http://192.168.1.20:8096');
    expect(targetUrl('https://nas.lan:5001/web/')).toBe('https://nas.lan:5001');
    expect(targetUrl('ftp://nas')).toBeUndefined();
    expect(targetUrl('http://user:secret@nas')).toBeUndefined();
  });
  it('makes a name from a service and finds the usual domain', () => {
    expect(labelOf('Home Assistant')).toBe('home-assistant');
    expect(labelOf('Médiathèque ✨')).toBe('mediatheque');
    expect(usualDomain([{ host: 'a.home.arpa' }, { host: 'b.home.arpa' }, { host: 'x.example.com' }, { host: '*.home.arpa' }])).toBe('home.arpa');
    expect(cleanDomain('.Home.Arpa.')).toBe('home.arpa');
    expect(cleanDomain('not a domain')).toBeUndefined();
  });
  it('says when a name is served or listed already', () => {
    expect(nameTaken('media.home.arpa', [{ host: 'media.home.arpa' }], [])).toBe('served');
    expect(nameTaken('media.home.arpa', [], [media])).toBe('pending');
    expect(nameTaken('new.home.arpa', [], [media])).toBeUndefined();
  });
  it('writes Caddyfile blocks like hand-written ones', () => {
    expect(caddyBlocks([media, nas])).toBe([
      'media.home.arpa {', '\ttls internal', '\treverse_proxy 192.168.1.20:8096', '}',
      '',
      'nas.home.arpa {', '\ttls internal', '\treverse_proxy https://192.168.1.5:5001 {', '\t\ttransport http {', '\t\t\ttls_insecure_skip_verify', '\t\t}', '\t}', '}',
    ].join('\n'));
    // A public name gets Caddy's automatic certificate.
    expect(caddyBlocks([{ ...media, host: 'media.example.com' }])).not.toContain('tls internal');
  });
  it('writes a Traefik dynamic configuration with distinct keys', () => {
    const yaml = traefikYaml([media, { ...media, id: 'c', host: 'media.example.com' }]);
    expect(yaml).toContain('rule: "Host(`media.home.arpa`)"');
    expect(yaml).toContain('    media-2:');
    expect(yaml).toContain('          - url: "http://192.168.1.20:8096"');
  });
  it('lists the fields of Nginx Proxy Manager', () => {
    expect(npmFields([nas])).toEqual([{ host: 'nas.home.arpa', scheme: 'https', forwardHost: '192.168.1.5', port: '5001' }]);
    expect(configText('npm', [media])).toBe('media.home.arpa  →  http://192.168.1.20:8096');
  });
});
