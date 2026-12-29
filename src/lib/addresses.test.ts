import { expect, it } from 'vitest';
import { ADDRESS } from './addresses';

it('finds the addresses in a sentence, and leaves the rest', () => {
  const hidden = (text: string) => text.replace(ADDRESS, '•••');
  expect(hidden('http://nas.lan:8080/ui no longer answers')).toBe('••• no longer answers');
  expect(hidden('192.0.2.20:5055, fd7a:115c:a1e0::1 and photos.home.arpa')).toBe('•••, ••• and •••');
  expect(hidden('timeout on my-box.tail1234.ts.net:443 (3 s)')).toBe('timeout on ••• (3 s)');
  for (const text of ['Proxmox VE 9.1.2', '12:30', 'docker-compose.yml', '1.25.3 → 1.26.0', 'job errors']) expect(hidden(text)).toBe(text);
});
