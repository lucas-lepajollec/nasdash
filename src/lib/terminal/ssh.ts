import crypto from 'crypto';
import { Client } from 'ssh2';
import type { DeviceSsh } from '@/lib/types';

/** OpenSSH's form of a host key fingerprint: `SHA256:` and the unpadded base64 of its digest. */
export function hostKeyFingerprint(key: Buffer): string {
  return `SHA256:${crypto.createHash('sha256').update(key).digest('base64').replace(/=+$/, '')}`;
}

/** Why a connection failed, as the interface explains it (`terminal.error.<code>`). */
export type TerminalErrorCode =
  | 'notConfigured'
  | 'unknownMachine'
  | 'hostKeyChanged'
  | 'authFailed'
  | 'unreachable'
  | 'timeout'
  | 'tooMany'
  | 'closed'
  /** An access to the logs alone, on a server without the script that reads them. */
  | 'notInstalled'
  | 'failed';

export class TerminalError extends Error {
  readonly code: TerminalErrorCode;
  /** The fingerprint the machine presented, when one was seen. */
  readonly fingerprint?: string;

  constructor(code: TerminalErrorCode, fingerprint?: string) {
    super(code);
    this.name = 'TerminalError';
    this.code = code;
    this.fingerprint = fingerprint;
  }
}

const READY_TIMEOUT_MS = 10_000;

function classify(error: Error & { level?: string; code?: string }, fingerprint: string): TerminalError {
  if (error.level === 'client-authentication') return new TerminalError('authFailed', fingerprint || undefined);
  if (error.level === 'client-timeout' || error.code === 'ETIMEDOUT') return new TerminalError('timeout', fingerprint || undefined);
  if (error.level === 'client-socket' || ['ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH', 'ENETUNREACH', 'EAI_AGAIN', 'ECONNRESET'].includes(error.code ?? '')) {
    return new TerminalError('unreachable', fingerprint || undefined);
  }
  return new TerminalError('failed', fingerprint || undefined);
}

/**
 * Opens an SSH connection with NasDash's key. The machine must present the
 * trusted fingerprint when one is saved; without one, any key is accepted and
 * returned so the caller can trust it (OpenSSH's `accept-new`).
 */
export function connectSsh(target: DeviceSsh, privateKey: string): Promise<{ client: Client; fingerprint: string }> {
  return new Promise((resolve, reject) => {
    const client = new Client();
    let fingerprint = '';
    let refused = false;
    let settled = false;
    const fail = (error: TerminalError) => {
      if (settled) return;
      settled = true;
      client.end();
      reject(error);
    };
    client.on('ready', () => {
      if (settled) return;
      settled = true;
      resolve({ client, fingerprint });
    });
    client.on('error', error => fail(refused ? new TerminalError('hostKeyChanged', fingerprint) : classify(error, fingerprint)));
    client.on('close', () => fail(refused ? new TerminalError('hostKeyChanged', fingerprint) : new TerminalError('closed', fingerprint || undefined)));
    try {
      client.connect({
        host: target.address,
        port: target.port ?? 22,
        username: target.username,
        privateKey,
        readyTimeout: READY_TIMEOUT_MS,
        keepaliveInterval: 20_000,
        // Only the key: no password or keyboard prompt is ever tried.
        authHandler: ['publickey'],
        hostVerifier: (key: Buffer) => {
          fingerprint = hostKeyFingerprint(key);
          if (target.hostKey && target.hostKey !== fingerprint) {
            refused = true;
            return false;
          }
          return true;
        },
      });
    } catch {
      fail(new TerminalError('failed'));
    }
  });
}

const OPEN = 'nasdash-open', PROBE_TIMEOUT_MS = 5_000;

/**
 * What the machine lets NasDash's key do there: anything, or only what the
 * line installed for the logs allows (`restrict,command=…`), whatever is asked.
 */
export function probeAccess(client: Client): Promise<'logs' | 'all'> {
  return new Promise(resolve => {
    let said = '';
    const answer = () => { clearTimeout(timer); resolve(said.includes(OPEN) ? 'all' : 'logs'); };
    const timer = setTimeout(answer, PROBE_TIMEOUT_MS);
    client.exec(`echo ${OPEN}`, (error, stream) => {
      if (error) { answer(); return; }
      stream.on('data', (data: Buffer) => { said += data.toString(); });
      stream.stderr.resume();
      stream.on('close', answer);
    });
  });
}
