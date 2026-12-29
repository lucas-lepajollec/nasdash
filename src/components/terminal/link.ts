/**
 * The browser's half of a terminal session (see `src/lib/terminal/sessions.ts`):
 * opens or finds the shell of a machine, draws its output as it streams, and
 * sends keystrokes (in order, gathered while a request is on its way) and the
 * window size. Following a machine's journal (`logs`) works the same, without
 * the keystrokes. The session's id is kept for this browser tab, so a reload
 * finds the same shell.
 */

export type LinkState =
  | { status: 'connecting' }
  | { status: 'open' }
  /** `silent`: it ended without having shown anything. */
  | { status: 'ended'; silent?: boolean }
  | { status: 'error'; code: string; message: string; fingerprint?: string };

interface Sink {
  write(text: string): void;
  reset(): void;
}

export type LinkKind = 'shell' | 'logs';

const STORAGE_KEY = 'nasdash.terminal.sessions';

function storedSessions(): Record<string, string> {
  try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, string>; } catch { return {}; }
}

function storeSession(deviceId: string, id: string | null): void {
  try {
    const all = storedSessions();
    if (id) all[deviceId] = id; else delete all[deviceId];
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch { /* private mode: the session is simply not found again after a reload */ }
}

export class TerminalLink {
  private id: string | null = null;
  private source: EventSource | null = null;
  private pending = '';
  private sending = false;
  private size = { cols: 80, rows: 24 };
  private sizeTimer = 0;
  private received = false;
  private drew = false;
  /** A machine's shell and its journal are two sessions. */
  private readonly key: string;
  private disposed = false;

  constructor(
    private readonly deviceId: string,
    private readonly sink: Sink,
    private readonly onState: (state: LinkState) => void,
    private readonly kind: LinkKind = 'shell',
  ) {
    this.key = kind === 'logs' ? `logs:${deviceId}` : deviceId;
  }

  /** Finds this machine's shell again, or opens one. */
  start(cols: number, rows: number): void {
    this.size = { cols, rows };
    const known = storedSessions()[this.key];
    if (known) this.attach(known, true);
    else void this.open();
  }

  /** A new shell (after one ended, or another attempt after an error). */
  async open(): Promise<void> {
    this.detach();
    this.onState({ status: 'connecting' });
    try {
      const response = await fetch('/api/terminal/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: this.deviceId, ...this.size, ...(this.kind === 'logs' ? { kind: 'logs' } : {}) }),
      });
      const body = await response.json().catch(() => ({})) as { id?: string; code?: string; error?: string; fingerprint?: string };
      if (this.disposed) { if (body.id) void this.end(body.id); return; }
      if (!response.ok || !body.id) {
        this.onState({ status: 'error', code: body.code ?? 'failed', message: body.error ?? 'terminal.error.failed', fingerprint: body.fingerprint });
        return;
      }
      storeSession(this.key, body.id);
      this.sink.reset();
      this.attach(body.id, false);
    } catch {
      if (!this.disposed) this.onState({ status: 'error', code: 'unreachable', message: 'terminal.error.network' });
    }
  }

  private attach(id: string, resuming: boolean): void {
    this.detach();
    this.id = id;
    this.received = false;
    this.drew = false;
    const source = new EventSource(`/api/terminal/sessions/${encodeURIComponent(id)}/stream`);
    this.source = source;
    const ready = () => {
      if (this.received || this.source !== source) return;
      this.received = true;
      this.onState({ status: 'open' });
      // A resumed shell may have been drawn at another size.
      this.sendSize();
    };
    source.addEventListener('output', event => {
      ready();
      this.drew = true;
      this.sink.write(JSON.parse((event as MessageEvent<string>).data) as string);
    });
    source.addEventListener('open', () => {
      if (this.received) this.onState({ status: 'open' });
      // A kept shell that no longer exists answers at once with its end: wait for it.
      else window.setTimeout(ready, resuming ? 400 : 0);
    });
    source.addEventListener('reset', () => this.sink.reset());
    source.addEventListener('exit', () => {
      this.detach();
      this.id = null;
      storeSession(this.key, null);
      // A shell kept from an earlier visit that no longer exists: a new one, quietly.
      if (resuming && !this.received) void this.open();
      else this.onState({ status: 'ended', ...(this.drew ? {} : { silent: true }) });
    });
    // The browser reconnects by itself (asking for what followed the last
    // output drawn); meanwhile the terminal says it is reconnecting.
    source.onerror = () => { if (source.readyState !== EventSource.CLOSED && this.received) this.onState({ status: 'connecting' }); };
  }

  private detach(): void {
    this.source?.close();
    this.source = null;
  }

  input(data: string): void {
    if (!this.id || !this.received) return;
    this.pending += data;
    void this.flush();
  }

  private async flush(): Promise<void> {
    if (this.sending || !this.pending || !this.id) return;
    this.sending = true;
    const input = this.pending;
    this.pending = '';
    try {
      await this.post({ input });
    } finally {
      this.sending = false;
      if (this.pending) void this.flush();
    }
  }

  resize(cols: number, rows: number): void {
    if (cols === this.size.cols && rows === this.size.rows) return;
    this.size = { cols, rows };
    window.clearTimeout(this.sizeTimer);
    this.sizeTimer = window.setTimeout(() => this.sendSize(), 120);
  }

  private sendSize(): void {
    if (this.id && this.received) void this.post(this.size);
  }

  private async post(body: object): Promise<void> {
    const id = this.id;
    if (!id) return;
    try {
      const response = await fetch(`/api/terminal/sessions/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (response.status === 404 && this.id === id) {
        this.detach();
        storeSession(this.key, null);
        this.onState({ status: 'ended' });
      }
    } catch { /* the stream reports the connection */ }
  }

  private async end(id: string): Promise<void> {
    try { await fetch(`/api/terminal/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }); } catch { /* ends by itself when idle */ }
  }

  /** Ends the shell on the machine. */
  async close(): Promise<void> {
    const id = this.id;
    this.detach();
    this.id = null;
    storeSession(this.key, null);
    if (id) await this.end(id);
    this.onState({ status: 'ended' });
  }

  /** Stops drawing; the shell stays open on the server (found again later). */
  dispose(): void {
    this.disposed = true;
    window.clearTimeout(this.sizeTimer);
    this.detach();
  }
}
