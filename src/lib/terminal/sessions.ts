import crypto from 'crypto';
import type { Client, ClientChannel } from 'ssh2';
import { readConfig, writeConfig } from '@/lib/config';
import { terminalKey } from './key';
import { commandOf } from './commands';
import { terminalMachines, type TerminalMachine } from './machines';
import { connectSsh, TerminalError } from './ssh';

/**
 * Terminal sessions: one SSH shell per open machine, kept on the server so
 * that switching machines, reloading the page or a dropped stream finds the
 * shell where it was. The browser reads the output as a stream of numbered
 * chunks (a reconnecting stream asks for what came after the last one it
 * drew) and sends keystrokes and sizes with small requests.
 *
 * A `logs` session follows the machine's system journal the same way; nothing
 * typed ever reaches it.
 *
 * A session belongs to the administrator who opened it. It ends with the
 * shell, when closed, or after a while with nobody watching it.
 */

export type TerminalEvent =
  | { type: 'data'; seq: number; text: string }
  /** The output kept no longer reaches back to what the browser drew: start again from what is kept. */
  | { type: 'reset' }
  | { type: 'exit' };

type Listener = (event: TerminalEvent) => void;
export type TerminalKind = 'shell' | 'logs';

interface Session {
  id: string;
  kind: TerminalKind;
  owner: string;
  deviceId: string;
  /** The saved access it signed in with: its own, or its Proxmox server's. */
  accessId: string;
  client: Client;
  channel: ClientChannel;
  decoder: TextDecoder;
  chunks: { seq: number; text: string }[];
  kept: number;
  seq: number;
  listeners: Set<Listener>;
  idle: ReturnType<typeof setTimeout> | null;
  ended: boolean;
  /** Someone has read it: until then, what it said is kept a little after its end. */
  read: boolean;
}

export const TERMINAL_LIMITS = {
  /** Open sessions of each kind on this NasDash, all administrators together. */
  sessions: 12,
  /** Output kept for a returning browser (characters). */
  scrollback: 256 * 1024,
  /** A session nobody watches ends after this. */
  idleMs: 15 * 60_000,
  /** A journal is read again from its end: nothing to keep for long. */
  logsIdleMs: 60_000,
  /** What a session that ended at once had to say waits this long for the browser that opened it. */
  unreadMs: 10_000,
  cols: { min: 10, max: 500 },
  rows: { min: 4, max: 200 },
} as const;

const globalStore = globalThis as typeof globalThis & { __nasdashTerminalSessions?: Map<string, Session> };
const sessions = (globalStore.__nasdashTerminalSessions ??= new Map<string, Session>());

const clamp = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? value : min)));

function emit(session: Session, event: TerminalEvent): void {
  for (const listener of session.listeners) {
    try { listener(event); } catch { /* a closed stream */ }
  }
}

function push(session: Session, text: string): void {
  if (!text) return;
  session.seq += 1;
  session.chunks.push({ seq: session.seq, text });
  session.kept += text.length;
  while (session.kept > TERMINAL_LIMITS.scrollback && session.chunks.length > 1) {
    session.kept -= session.chunks.shift()!.text.length;
  }
  emit(session, { type: 'data', seq: session.seq, text });
}

function end(session: Session): void {
  if (session.ended) return;
  session.ended = true;
  if (session.idle) clearTimeout(session.idle);
  if (session.read) sessions.delete(session.id);
  else setTimeout(() => sessions.delete(session.id), TERMINAL_LIMITS.unreadMs).unref?.();
  push(session, session.decoder.decode());
  emit(session, { type: 'exit' });
  session.listeners.clear();
  try { session.channel.close(); } catch { /* ignore */ }
  session.client.end();
}

function watchIdle(session: Session): void {
  if (session.idle) clearTimeout(session.idle);
  session.idle = session.listeners.size ? null : setTimeout(() => end(session), session.kind === 'logs' ? TERMINAL_LIMITS.logsIdleMs : TERMINAL_LIMITS.idleMs);
  session.idle?.unref?.();
}

/** Saves the fingerprint a machine presented on its first connection. */
function trust(accessId: string, fingerprint: string): void {
  const config = readConfig();
  const ssh = terminalMachines(config).find(candidate => candidate.id === accessId)?.ssh;
  if (!ssh || ssh.hostKey) return;
  ssh.hostKey = fingerprint;
  if (!writeConfig(config)) console.warn('[terminal] Could not save the trusted SSH fingerprint.');
}

const COMMAND_NOT_FOUND = 127;

/** The exit code of a command that ends at once; nothing for one that goes on. */
function earlyExit(channel: ClientChannel): Promise<number | undefined> {
  return new Promise(resolve => {
    let timer = setTimeout(resolve, 1_500);
    channel.on('exit', (code: number | null) => { clearTimeout(timer); resolve(code ?? undefined); });
    channel.on('close', () => { clearTimeout(timer); resolve(undefined); });
    // It speaks: either its last words, or logs that must not wait.
    channel.once('data', () => { clearTimeout(timer); timer = setTimeout(resolve, 150); });
  });
}

export async function openTerminal(owner: string, device: TerminalMachine, size: { cols: number; rows: number }, kind: TerminalKind = 'shell'): Promise<string> {
  if ([...sessions.values()].filter(session => session.kind === kind && !session.ended).length >= TERMINAL_LIMITS.sessions) throw new TerminalError('tooMany');
  const command = commandOf(device, kind), accessId = device.through?.accessId ?? device.id;
  const { client, fingerprint } = await connectSsh(device.ssh, terminalKey().privateKey);
  if (!device.ssh.hostKey) trust(accessId, fingerprint);
  const cols = clamp(size.cols, TERMINAL_LIMITS.cols);
  const rows = clamp(size.rows, TERMINAL_LIMITS.rows);
  const channel = await new Promise<ClientChannel>((resolve, reject) => {
    const opened = (error: Error | undefined, stream: ClientChannel) => (error ? reject(new TerminalError('failed')) : resolve(stream));
    const pty = { term: 'xterm-256color', cols, rows };
    // With a terminal of its own, a command (what follows the journal…) ends with the connection.
    if (command) client.exec(command, { pty }, opened);
    else client.shell(pty, opened);
  }).catch(error => { client.end(); throw error; });
  const session: Session = {
    id: crypto.randomBytes(18).toString('base64url'),
    kind,
    owner,
    deviceId: device.id,
    accessId,
    client,
    channel,
    decoder: new TextDecoder(),
    chunks: [],
    kept: 0,
    seq: 0,
    listeners: new Set(),
    idle: null,
    ended: false,
    read: false,
  };
  sessions.set(session.id, session);
  const read = (data: Buffer) => push(session, session.decoder.decode(data, { stream: true }));
  channel.on('data', read);
  channel.stderr.on('data', read);
  channel.on('close', () => end(session));
  client.on('close', () => end(session));
  client.on('error', () => end(session));
  watchIdle(session);
  // The server has no script to answer an access to the logs alone.
  if (command && device.ssh.only && await earlyExit(channel) === COMMAND_NOT_FOUND) {
    end(session);
    sessions.delete(session.id);
    throw new TerminalError('notInstalled');
  }
  console.info(`[terminal] ${owner} opened ${kind === 'logs' ? 'the logs of' : 'a terminal on'} ${device.name}.`);
  return session.id;
}

function owned(id: string, owner: string): Session | null {
  const session = sessions.get(id);
  return session && session.owner === owner && !session.ended ? session : null;
}

/**
 * Follows a session's output from after `after` (0: everything kept). Returns
 * the function that stops following, or null for an unknown session.
 */
export function attachTerminal(id: string, owner: string, after: number, listener: Listener): (() => void) | null {
  const session = sessions.get(id);
  if (!session || session.owner !== owner) return null;
  session.read = true;
  const first = session.chunks[0]?.seq ?? session.seq + 1;
  // What the browser drew is no longer all there: it starts again from what is kept.
  if (after > 0 && after < first - 1) listener({ type: 'reset' });
  const from = after >= first - 1 ? after : 0;
  for (const chunk of session.chunks) if (chunk.seq > from) listener({ type: 'data', seq: chunk.seq, text: chunk.text });
  if (session.ended) {
    sessions.delete(id);
    listener({ type: 'exit' });
    return () => {};
  }
  session.listeners.add(listener);
  watchIdle(session);
  return () => {
    session.listeners.delete(listener);
    if (!session.ended) watchIdle(session);
  };
}

export function writeTerminal(id: string, owner: string, data: string): boolean {
  const session = owned(id, owner);
  if (!session) return false;
  if (session.kind === 'shell') session.channel.write(data);
  return true;
}

export function resizeTerminal(id: string, owner: string, cols: number, rows: number): boolean {
  const session = owned(id, owner);
  if (!session) return false;
  session.channel.setWindow(clamp(rows, TERMINAL_LIMITS.rows), clamp(cols, TERMINAL_LIMITS.cols), 0, 0);
  return true;
}

export function closeTerminal(id: string, owner: string): boolean {
  const session = owned(id, owner);
  if (!session) return false;
  end(session);
  return true;
}

/** Ends every session that signed in with an access (it was changed or removed): a machine's, or a whole Proxmox server's. */
export function closeMachineTerminals(accessId: string): void {
  for (const session of [...sessions.values()]) if (session.accessId === accessId || session.deviceId === accessId) end(session);
}
