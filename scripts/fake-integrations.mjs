#!/usr/bin/env node
/**
 * Fake monitoring servers for trying integrations without installing them.
 * Each one answers like the real API, from the sample files in
 * `src/integrations/<id>/samples/`, with values that move a little on every
 * request so graphs are alive. Local only (127.0.0.1), fictional data.
 *
 *   npm run fake:integrations
 *
 * Then add a device in NasDash with IP 127.0.0.1 and one of the ports below.
 */
import http from 'node:http';
import https from 'node:https';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', 'src', 'integrations');
const sample = (id, name) => JSON.parse(readFileSync(join(root, id, 'samples', `${name}.json`), 'utf8'));
const wobble = (value, spread = 6) => Math.max(0, Math.min(100, value + (Math.random() - 0.5) * spread));

/** Glances: newest API first, like a real Glances 4 (`/api/5` answers 404). */
function glances(data) {
  return (req, res) => {
    if (req.url !== '/api/4/all') return send(res, 404, 'Not found', 'text/plain');
    const live = structuredClone(data);
    live.cpu.total = wobble(live.cpu.total);
    live.mem.percent = wobble(live.mem.percent, 1);
    send(res, 200, JSON.stringify(live));
  };
}

/** Libre Hardware Monitor web server: one JSON tree at `/data.json`. */
function lhm(data) {
  return (req, res) => req.url === '/data.json' ? send(res, 200, JSON.stringify(data)) : send(res, 404, 'Not found', 'text/plain');
}

/**
 * Docker Engine API (enough for the container list, images and volumes).
 * Podman's Docker-compatible API answers the same way.
 */
function docker(containers) {
  return (req, res) => {
    const path = (req.url ?? '').split('?')[0];
    if (path === '/containers/json') return send(res, 200, JSON.stringify(containers));
    // Started, stopped, restarted: remembered until this script ends.
    const asked = req.method === 'POST' && /^\/containers\/([^/]+)\/(start|stop|restart)$/.exec(path), one = asked && containers.find(item => item.Id.startsWith(asked[1]));
    if (one) { Object.assign(one, asked[2] === 'stop' ? { State: 'exited', Status: 'Exited (0) 1 second ago' } : { State: 'running', Status: 'Up 1 second' }); res.writeHead(204); return res.end(); }
    const shown = /^\/containers\/([^/]+)\/(json|stats|logs)$/.exec(path), item = shown && containers.find(candidate => candidate.Id.startsWith(shown[1]));
    if (item && shown[2] === 'json') return send(res, 200, JSON.stringify({
      Id: item.Id, Name: item.Names[0], Created: new Date(item.Created * 1000).toISOString(), RestartCount: 0, Mounts: item.Mounts ?? [],
      Config: { Image: item.Image, Env: ['TZ=Europe/Paris'], Labels: item.Labels ?? {} }, State: { Status: item.State, StartedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(), FinishedAt: new Date(Date.now() - 2 * 3_600_000).toISOString() },
      HostConfig: { PortBindings: Object.fromEntries((item.Ports ?? []).filter(port => port.PublicPort).map(port => [`${port.PrivatePort}/${port.Type}`, [{ HostIp: port.IP ?? '', HostPort: String(port.PublicPort) }]])) },
    }));
    if (item && shown[2] === 'stats') return send(res, 200, JSON.stringify({
      cpu_stats: { cpu_usage: { total_usage: 2_000_000_000 + Math.round(Math.random() * 90_000_000) }, system_cpu_usage: 101_000_000_000, online_cpus: 4 }, precpu_stats: { cpu_usage: { total_usage: 1_980_000_000 }, system_cpu_usage: 100_000_000_000, online_cpus: 4 },
      memory_stats: { usage: 420_000_000, limit: 16_000_000_000, stats: { inactive_file: 30_000_000 } },
    }));
    if (item) { const line = `${new Date().toISOString()} ${item.Names[0].slice(1)} is ready\n`, head = Buffer.alloc(8); head[0] = 1; head.writeUInt32BE(Buffer.byteLength(line), 4); res.writeHead(200, { 'Content-Type': 'application/vnd.docker.raw-stream' }); return res.end(Buffer.concat([head, Buffer.from(line)])); }
    if (path === '/images/json') return send(res, 200, '[]');
    if (path === '/volumes') return send(res, 200, JSON.stringify({ Volumes: [], Warnings: null }));
    send(res, 404, JSON.stringify({ message: 'page not found' }));
  };
}

/** Netdata Agent: every chart at once. */
function netdata(data) {
  return (req, res) => {
    if (!(req.url ?? '').startsWith('/api/v1/allmetrics')) return send(res, 404, 'Not found', 'text/plain');
    const live = structuredClone(data);
    live['system.cpu'].dimensions.user.value = wobble(live['system.cpu'].dimensions.user.value);
    send(res, 200, JSON.stringify(live));
  };
}

/** Beszel hub: login with nasdash@example.com / fake-password, then the systems list. */
function beszel(data) {
  const token = 'fake-beszel-token';
  return (req, res) => {
    const path = (req.url ?? '').split('?')[0];
    if (req.method === 'POST' && path.endsWith('/auth-with-password')) {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        const { identity, password } = JSON.parse(body || '{}');
        if (identity === 'nasdash@example.com' && password === 'fake-password') send(res, 200, JSON.stringify({ token, record: { id: 'u1' } }));
        else send(res, 400, JSON.stringify({ message: 'Failed to authenticate.' }));
      });
      return;
    }
    if (path === '/api/collections/systems/records') {
      if (req.headers.authorization !== token) return send(res, 401, JSON.stringify({ message: 'Unauthorized' }));
      const live = structuredClone(data);
      live.items[0].info.cpu = wobble(live.items[0].info.cpu);
      return send(res, 200, JSON.stringify(live));
    }
    send(res, 404, JSON.stringify({ message: 'Not found' }));
  };
}

/** Prometheus: answers each node_exporter query of the collector (instance 192.0.2.10:9100). */
function prometheus(data) {
  // Most specific needles first (the cores query also names node_cpu_seconds_total).
  const byQuery = [
    ['count(node_cpu_seconds_total', 'cores'], ['node_network_receive', 'netRx'], ['node_network_transmit', 'netTx'],
    ['node_load15', 'load15'], ['node_load5', 'load5'], ['node_load1', 'load1'], ['node_boot_time_seconds', 'uptime'],
    ['node_cpu_seconds_total', 'cpu'], ['MemTotal', 'memoryTotal'], ['MemAvailable', 'memoryAvailable'],
    ['node_filesystem_size_bytes', 'fsSize'], ['node_filesystem_avail_bytes', 'fsAvail'], ['node_hwmon_temp_celsius', 'temperature'],
  ];
  return (req, res) => {
    const url = new URL(req.url ?? '/', 'http://fake');
    if (url.pathname !== '/api/v1/query') return send(res, 404, 'Not found', 'text/plain');
    const query = url.searchParams.get('query') ?? '';
    const known = query.includes('instance="192.0.2.10:9100"');
    const name = byQuery.find(([needle]) => query.includes(needle))?.[1];
    const result = known && name ? structuredClone(data[name]) : [];
    if (name === 'cpu' && result[0]) result[0].value[1] = String(wobble(Number(result[0].value[1])));
    send(res, 200, JSON.stringify({ status: 'success', data: { resultType: 'vector', result } }));
  };
}

/** Headscale: node list with the API key "fake-headscale-key". */
function headscale(data) {
  return (req, res) => {
    if ((req.url ?? '').split('?')[0] !== '/api/v1/node') return send(res, 404, JSON.stringify({ message: 'Not Found' }));
    if (req.headers.authorization !== 'Bearer fake-headscale-key') return send(res, 401, 'Unauthorized', 'text/plain');
    send(res, 200, JSON.stringify(data));
  };
}

/** Portainer: relays the Docker API of environment 1 (API key "fake-portainer-key"). */
function portainer(containers) {
  const engine = docker(containers);
  return (req, res) => {
    if (req.headers['x-api-key'] !== 'fake-portainer-key') return send(res, 401, JSON.stringify({ message: 'Unauthorized' }));
    // One Docker, one behind an agent, and a Kubernetes NasDash leaves out.
    if ((req.url ?? '').startsWith('/api/endpoints?')) return send(res, 200, JSON.stringify([{ Id: 1, Name: 'local', Type: 1 }, { Id: 4, Name: 'media-server', Type: 2 }, { Id: 5, Name: 'cluster', Type: 5 }]));
    const prefix = '/api/endpoints/1/docker';
    if (!(req.url ?? '').startsWith(prefix)) return send(res, 404, JSON.stringify({ message: 'Environment not found' }));
    req.url = req.url.slice(prefix.length) || '/';
    engine(req, res);
  };
}

/** Dockhand: its own API, environment 1, token "dh_fake-dockhand-token". */
function dockhand(containers) {
  return (req, res) => {
    // A second token, whose role may not list the environments.
    const hidden = req.headers.authorization === 'Bearer dh_fake-limited-token';
    if (!hidden && req.headers.authorization !== 'Bearer dh_fake-dockhand-token') return send(res, 401, JSON.stringify({ error: 'Unauthorized' }));
    const url = new URL(req.url ?? '/', 'http://fake');
    if (url.pathname === '/api/environments' && hidden) return send(res, 403, JSON.stringify({ error: 'Permission denied' }));
    if (url.pathname === '/api/environments') return send(res, 200, JSON.stringify([{ id: 1, name: 'nas', connectionType: 'socket' }, { id: 2, name: 'media-server', connectionType: 'hawser-standard' }, { id: 3, name: 'raspberry', connectionType: 'hawser-edge' }]));
    if (url.searchParams.get('env') !== '1') return send(res, 404, JSON.stringify({ error: 'Environment not found' }));
    if (url.pathname === '/api/containers') return send(res, 200, JSON.stringify(containers));
    if (url.pathname === '/api/images') return send(res, 200, '[]');
    if (url.pathname === '/api/volumes') return send(res, 200, '[]');
    send(res, 404, JSON.stringify({ error: 'Not found' }));
  };
}

/** Saved widget services; authenticated and stateful, all fixtures fictional. */
async function serviceBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body) > 16384) throw new Error('Body too large');
  }
  return JSON.parse(body || '{}');
}
// Small raster fixture; no external assets are fetched.
const photoPixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
function widgetService(id, data) {
  let enabled = true, resumes = 0;
  return async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://fake');
      const path = url.pathname;
      if (resumes && Date.now() >= resumes) { enabled = true; resumes = 0; }
      const json = value => send(res, 200, JSON.stringify(value));
      if (id === 'pihole') {
        if (path === '/api/auth' && req.method === 'POST') {
          const body = await serviceBody(req);
          return body.password === 'fake-password' ? json(data.auth) : send(res, 401, '{}');
        }
        if (req.headers['x-ftl-sid'] !== data.auth.session.sid) return send(res, 401, '{}');
        if (path === '/api/dns/blocking') {
          if (req.method === 'POST') { const body = await serviceBody(req); enabled = body.blocking === true; resumes = !enabled && body.timer ? Date.now() + body.timer * 1000 : 0; }
          return json({ blocking: enabled ? 'enabled' : 'disabled', timer: resumes ? (resumes - Date.now()) / 1000 : null });
        }
        if (path === '/api/stats/summary') return json(data.summary);
        if (path === '/api/history') { const live = structuredClone(data.history); const now = Math.floor(Date.now() / 3600000) * 3600; live.history.forEach((point, i) => point.timestamp = now - (23 - i) * 3600); return json(live); }
        if (path === '/api/stats/top_domains') return json(url.searchParams.get('blocked') === 'true' ? data.blocked : data.queried);
        if (path === '/api/stats/top_clients') return json(data.clients);
      } else if (id === 'adguard') {
        if (req.headers.authorization !== `Basic ${Buffer.from('admin:fake-password').toString('base64')}`) return send(res, 401, '{}');
        if (path === '/control/protection' && req.method === 'POST') { const body = await serviceBody(req); enabled = body.enabled === true; resumes = !enabled && body.duration ? Date.now() + body.duration : 0; return json({}); }
        if (path === '/control/status') return json({ ...data.status, protection_enabled: enabled, protection_disabled_duration: resumes ? resumes - Date.now() : 0 });
        if (path === '/control/stats') return json(data.stats);
        if (path === '/control/filtering/status') return json(data.filtering);
      } else if (id === 'immich') {
        if (req.headers['x-api-key'] !== 'fake-immich-key') return send(res, 401, '{}');
        if (path === '/api/users/me' || path === '/api/server/about') return json(data.user);
        if (path === '/api/server/statistics') return json(data.statistics);
        if (path === '/api/albums') return json(data.albums);
        if (path.startsWith('/api/albums/')) return json({ ...data.albums[0], assets: data.assets });
        if (path === '/api/memories') return json([{ assets: data.assets }]);
        if (path === '/api/search/random' || path === '/api/search/metadata') {
          const body = await serviceBody(req);
          let assets = body.isFavorite ? data.assets.filter(asset => asset.isFavorite) : data.assets;
          if (body.takenAfter) assets = assets.filter(asset => asset.fileCreatedAt >= body.takenAfter && asset.fileCreatedAt < body.takenBefore);
          assets = assets.slice(0, Math.min(body.size ?? 12, 60));
          return json(path.endsWith('/random') ? assets : { assets: { items: assets, total: assets.length } });
        }
        if (/^\/api\/assets\/[a-f0-9-]+\/thumbnail$/.test(path)) return send(res, 200, photoPixel, 'image/png');
      } else if (id === 'photoprism') {
        if (req.headers.authorization !== 'Bearer fake-photoprism-token') return send(res, 401, '{}');
        if (path === '/api/v1/config') return json(data.config);
        if (path === '/api/v1/albums') return json(data.albums);
        if (path === '/api/v1/photos') return json((url.searchParams.get('favorite') === 'true' ? data.photos.filter(photo => photo.Favorite) : data.photos).slice(0, Number(url.searchParams.get('count') ?? 12)));
        if (/^\/api\/v1\/t\/[a-f0-9]{40}\/fictional-preview-token\/fit_(720|1920)$/.test(path)) return send(res, 200, photoPixel, 'image/png');
      }
      send(res, 404, '{}');
    } catch { send(res, 400, '{}'); }
  };
}

/** Integration kit services: each answers its sample, with the expected credentials. */
function syncthing(data) {
  let received = 1_000_000;
  return (req, res) => {
    if (req.headers['x-api-key'] !== 'fake-syncthing-key') return send(res, 403, 'CSRF Error');
    const url = new URL(req.url, 'http://fake');
    received += Math.round(2_000_000 + Math.random() * 4_000_000);
    if (url.pathname === '/rest/db/status') return send(res, 200, JSON.stringify(data.folderStatus[url.searchParams.get('folder')] ?? {}));
    const routes = { '/rest/system/status': data.status, '/rest/system/version': data.version, '/rest/config/folders': data.folders, '/rest/config/devices': data.devices,
      '/rest/system/connections': { ...data.connections, total: { ...data.connections.total, inBytesTotal: received } } };
    return url.pathname in routes ? send(res, 200, JSON.stringify(routes[url.pathname])) : send(res, 404, '404 page not found', 'text/plain');
  };
}
function speedtest(data) {
  return (req, res) => {
    if (req.headers.authorization !== 'Bearer fake-speedtest-token') return send(res, 401, JSON.stringify({ message: 'Unauthenticated.' }));
    const url = new URL(req.url, 'http://fake');
    if (url.pathname === '/api/v1/results') return send(res, 200, JSON.stringify(data));
    if (url.pathname === '/api/v1/speedtests/run' && req.method === 'POST') return send(res, 201, JSON.stringify({ data: { id: 99, status: 'waiting' }, message: 'Speedtest added to the queue.' }));
    return send(res, 404, JSON.stringify({ message: 'Not found.' }));
  };
}
function wud(data) {
  // An update takes a few seconds, then the container is up to date; triggers are listed per container.
  const containers = data.map(container => ({ ...container }));
  return (req, res) => {
    if (req.headers.authorization !== `Basic ${Buffer.from('admin:fake-password').toString('base64')}`) return send(res, 401, 'Unauthorized', 'text/plain');
    const path = new URL(req.url, 'http://fake').pathname;
    if (path === '/api/containers') return send(res, 200, JSON.stringify(containers));
    const match = /^\/api\/containers\/([^/]+)\/(triggers|watch)(?:\/([a-z]+)\/([A-Za-z0-9_-]+))?$/.exec(path);
    const container = match && containers.find(item => item.id === decodeURIComponent(match[1]));
    if (!container) return send(res, 404, JSON.stringify({ error: 'Not found' }));
    if (match[2] === 'watch') return send(res, 200, JSON.stringify(container));
    if (req.method === 'GET') return send(res, 200, JSON.stringify([{ id: 'docker.local', type: 'docker', name: 'local', configuration: {} }]));
    if (match[3] !== 'docker' || match[4] !== 'local') return send(res, 404, JSON.stringify({ error: 'Not found', message: 'Trigger not found' }));
    setTimeout(() => {
      Object.assign(container, { updateAvailable: false, updateKind: { kind: 'unknown' } });
      send(res, 200, '{}');
    }, 3000);
  };
}

/** Proxmox VE: a small cluster whose machines really start and stop, each action being a task of a few seconds. */
function proxmox(data) {
  const now = () => Math.floor(Date.now() / 1000), shift = now() - 1798070000;
  // The sample's dates are moved to today.
  const live = JSON.parse(JSON.stringify(data), (key, value) => (['starttime', 'endtime', 'ctime', 'time', 'next-run', 'snaptime'].includes(key) && typeof value === 'number' ? value + shift : value));
  return (req, res) => {
    if (req.headers.authorization !== 'PVEAPIToken=nasdash@pve!nasdash=fake-secret') return send(res, 401, '');
    const url = new URL(req.url, 'https://fake'), path = decodeURIComponent(url.pathname.replace('/api2/json', ''));
    const answer = value => send(res, 200, JSON.stringify({ data: value }));
    const action = req.method === 'POST' && /^\/nodes\/([^/]+)\/(qemu|lxc)\/(\d+)\/status\/(start|shutdown|reboot|stop)$/.exec(path);
    if (action) {
      const [, node, kind, vmid, verb] = action, guest = live['/cluster/resources'].find(item => item.id === `${kind}/${vmid}`);
      const task = { upid: `UPID:${node}:${now()}:${kind === 'lxc' ? 'vz' : 'qm'}${verb}:${vmid}:`, node, type: `${kind === 'lxc' ? 'vz' : 'qm'}${verb}`, id: vmid, user: 'nasdash@pve', starttime: now() };
      live['/cluster/tasks'].unshift(task);
      setTimeout(() => {
        // The old wiki never starts: what a failure looks like.
        const failed = vmid === '201';
        Object.assign(task, { endtime: now(), status: failed ? "startup for container '201' failed" : 'OK' });
        if (!failed) Object.assign(guest, verb === 'start' || verb === 'reboot' ? { status: 'running', uptime: 1, cpu: 0.2, mem: guest.maxmem * 0.3 } : { status: 'stopped', uptime: 0, cpu: 0, mem: 0 });
      }, 5000);
      return answer(task.upid);
    }
    const saving = /^\/nodes\/([^/]+)\/(?:(qemu|lxc)\/(\d+)\/snapshot(?:\/([^/]+)(\/rollback)?)?|vzdump)$/.exec(path);
    if (saving && req.method !== 'GET') {
      let body = '';
      req.on('data', part => { body += part; }).on('end', () => {
        const form = new URLSearchParams(body), [, node, kind, id, name, back] = saving, vmid = id ?? form.get('vmid'), list = `/nodes/${node}/${kind}/${vmid}/snapshot`;
        const task = { upid: `UPID:${node}:${now()}:${kind ? 'snapshot' : 'vzdump'}:${vmid}:`, node, type: kind ? `${kind === 'lxc' ? 'vz' : 'qm'}${back ? 'rollback' : req.method === 'DELETE' ? 'delsnapshot' : 'snapshot'}` : 'vzdump', id: vmid, user: 'nasdash@pve', starttime: now() };
        live['/cluster/tasks'].unshift(task);
        console.log(`Proxmox: ${req.method} ${path} ${body}`);
        setTimeout(() => {
          Object.assign(task, { endtime: now(), status: 'OK' });
          if (!kind) for (const key of Object.keys(live)) if (key.startsWith(`/nodes/${node}/storage/${form.get('storage')}/content`)) live[key].push({ volid: `${form.get('storage')}:backup/${vmid}-${now()}`, vmid: Number(vmid), ctime: now(), size: 6e9, content: 'backup' });
          if (kind && req.method === 'DELETE') live[list] = live[list].filter(item => item.name !== name);
          else if (kind && !name) live[list] = [{ name: form.get('snapname'), snaptime: now(), description: form.get('description') }, ...(live[list] ?? [{ name: 'current' }])];
        }, 5000);
        answer(task.upid);
      });
      return undefined;
    }
    if (path === '/access/permissions') return answer({ [url.searchParams.get('path')]: { 'VM.Audit': 1, 'VM.PowerMgmt': 1, 'VM.Snapshot': 1, 'VM.Backup': 1, 'Datastore.Audit': 1, 'Datastore.AllocateSpace': 1 } });
    if (path.endsWith('/feature')) return answer({ hasFeature: 1 });
    if (path === '/cluster/resources') for (const item of live[path]) if (item.status === 'running' || item.status === 'online') item.cpu = wobble(item.cpu * 100, 3) / 100;
    if (path.endsWith('/rrddata')) return answer(Array.from({ length: 70 }, (_, index) => ({ time: now() - (70 - index) * 60, cpu: wobble(18, 14) / 100, maxcpu: 4, mem: 3.1e9 + index * 4e6, maxmem: 4294967296, netin: 90000 + Math.random() * 80000, netout: 30000 + Math.random() * 30000 })));
    // What the machines read: the nodes, and what runs on each.
    if (path === '/nodes') return answer(live['/cluster/resources'].filter(item => item.type === 'node'));
    const list = /^\/nodes\/([^/]+)\/(qemu|lxc|storage)$/.exec(path);
    if (list) return answer(live['/cluster/resources'].filter(item => item.type === list[2] && item.node === list[1]).map(item => ({ ...item, used: item.disk, total: item.maxdisk })));
    const own = /^\/nodes\/([^/]+)\/status$/.exec(path) ?? /^\/nodes\/[^/]+\/((?:qemu|lxc)\/\d+)\/status\/current$/.exec(path);
    if (own) { const item = live['/cluster/resources'].find(candidate => candidate.id === own[1] || candidate.id === `node/${own[1]}`); return answer({ ...item, memory: { used: item?.mem, total: item?.maxmem }, loadavg: ['0.52', '0.48', '0.40'], cpuinfo: { cpus: item?.maxcpu } }); }
    const found = live[path + url.search] ?? live[path];
    return found === undefined ? send(res, 501, JSON.stringify({ data: null })) : answer(found);
  };
}

/** A server that answers HTML instead of JSON (wrong port, login page…). */
const html = (_req, res) => send(res, 200, '<html><body>Login</body></html>', 'text/html');

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type });
  res.end(body);
}

const servers = [
  { port: 2611, name: 'Glances — healthy NAS', handler: glances(sample('glances', 'nas')) },
  { port: 2612, name: 'Libre Hardware Monitor — gaming PC', handler: lhm(sample('lhm', 'gaming-pc')) },
  { port: 2614, name: 'Docker Engine — 2 containers (host "127.0.0.1", port 2614)', handler: docker(sample('docker', 'containers').concat()) },
  { port: 2615, name: 'Netdata — server', handler: netdata(sample('netdata', 'server')) },
  { port: 2616, name: 'Beszel — system "nas" (nasdash@example.com / fake-password)', handler: beszel(sample('beszel', 'systems')) },
  { port: 2617, name: 'Prometheus — instance "192.0.2.10:9100"', handler: prometheus(sample('prometheus', 'node')) },
  { port: 2620, name: 'Headscale — API key "fake-headscale-key" (Tailscale widget settings)', handler: headscale(sample('headscale', 'nodes')) },
  { port: 2625, name: 'Portainer — environment 1, API key "fake-portainer-key"', handler: portainer(sample('docker', 'containers')) },
  { port: 2626, name: 'Dockhand — environment 1, token "dh_fake-dockhand-token"', handler: dockhand(sample('docker', 'dockhand-containers')) },
  { port: 2621, name: 'Pi-hole v6 — password "fake-password"', handler: widgetService('pihole', sample('pihole', 'service')) },
  { port: 2622, name: 'AdGuard Home — admin / fake-password', handler: widgetService('adguard', sample('adguard', 'service')) },
  { port: 2623, name: 'Immich — API key "fake-immich-key"', handler: widgetService('immich', sample('immich', 'service')) },
  { port: 2624, name: 'PhotoPrism — token "fake-photoprism-token"', handler: widgetService('photoprism', sample('photoprism', 'service')) },
  { port: 2627, name: 'Syncthing — API key "fake-syncthing-key"', handler: syncthing(sample('syncthing', 'service')) },
  { port: 2628, name: 'Speedtest Tracker — API token "fake-speedtest-token"', handler: speedtest(sample('speedtest', 'results')) },
  { port: 2629, name: "What's Up Docker — admin / fake-password", handler: wud(sample('wud', 'containers')) },
  { port: 2619, name: 'Error case — HTML instead of JSON (use with Glances)', handler: html },
];

/** The same fake Docker engine on a Unix socket ("Unix socket" connection). */
const socketDir = mkdtempSync(join(tmpdir(), 'nasdash-docker-'));
const socketPath = join(socketDir, 'docker.sock');
http.createServer(docker(sample('docker', 'containers'))).listen(socketPath, () => console.log(`  ${socketPath}  Docker Engine on a Unix socket`));

for (const { port, name, handler } of servers) {
  http.createServer(handler).listen(port, '127.0.0.1', () => console.log(`  127.0.0.1:${port}  ${name}`));
}

/**
 * Glances over HTTPS with a throwaway self-signed certificate (created with
 * openssl in a temp folder at each start): works only with "Accept a
 * self-signed certificate" enabled on the device, like a default Proxmox.
 */
const certDir = mkdtempSync(join(tmpdir(), 'nasdash-fake-'));
const openssl = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=127.0.0.1',
  '-keyout', join(certDir, 'key.pem'), '-out', join(certDir, 'cert.pem')], { stdio: 'ignore' });
if (openssl.status === 0) {
  const pair = { key: readFileSync(join(certDir, 'key.pem')), cert: readFileSync(join(certDir, 'cert.pem')) };
  https.createServer(pair, proxmox(sample('proxmox', 'cluster')))
    .listen(2630, '127.0.0.1', () => console.log('  https://127.0.0.1:2630  Proxmox VE — token nasdash@pve!nasdash, secret fake-secret, self-signed certificate'));
  https.createServer(pair, glances(sample('glances', 'nas')))
    .listen(2613, '127.0.0.1', () => console.log('  https://127.0.0.1:2613  Glances over HTTPS, self-signed certificate'));
} else {
  console.log('  (openssl not found: the HTTPS servers on 2613 and 2630 are skipped)');
}
console.log('Fake integrations (fictional data). Nothing listening on 2618 = "unreachable" case. Ctrl+C to stop.');
