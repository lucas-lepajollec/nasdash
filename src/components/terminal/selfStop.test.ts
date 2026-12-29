import { expect, it } from 'vitest';
import { stopsNasDash, typedLine, wrapped } from './selfStop';

it('recognises what stops NasDash from the line, its prompt or the title', () => {
  for (const line of [
    'me@nas:~/docker/nasdash$ docker compose up -d',
    'me@nas:~/docker/nasdash$ docker compose pull && docker compose up -d',
    'me@nas:~$ docker compose -f nasdash/compose.yml restart',
    'me@nas:~/nasdash$ docker-compose down',
    '$ sudo docker restart nasdash',
    '$ podman container stop nasdash',
  ]) expect(stopsNasDash(line), line).toBe(true);
  expect(stopsNasDash('$ docker compose up -d', 'me@nas: ~/docker/nasdash')).toBe(true);
});

it('lets the rest through: other services, reading, what already runs on its own', () => {
  for (const line of [
    'me@nas:~/docker/jellyfin$ docker compose up -d',
    'me@nas:~/docker/nasdash$ docker compose pull',
    'me@nas:~/docker/nasdash$ docker compose logs -f',
    'me@nas:~/docker/nasdash$ docker compose ps && ls',
    '$ docker logs nasdash',
    '$ cat nasdash/compose.yml',
    '~/docker/nasdash$ setsid nohup docker compose up -d >/tmp/log 2>&1 &',
    '~/docker/nasdash$ docker compose up -d &',
    `~/docker/nasdash$ ${wrapped('docker compose up -d')}`,
  ]) expect(stopsNasDash(line), line).toBe(false);
});

it('follows what the keyboard sends', () => {
  expect(typedLine('', 'dockes\x7fr up')).toBe('docker up');
  expect(typedLine('ls', '\r')).toBe('');
  expect(typedLine('ls', '\x03pwd')).toBe('pwd');
  expect(typedLine('a', '\x1b[D\x1b[200~b c\x1b[201~')).toBe('ab c');
});
