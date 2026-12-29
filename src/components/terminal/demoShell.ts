/**
 * The public demo's terminal: no machine is ever reached. A small shell in
 * the browser answers a few commands about the demo's fictional machines,
 * so the widget can be tried as it is used.
 */

export const DEMO_PUBLIC_KEY = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDemoKeyNotUsableAnywhereNasDashDemoOnly0 nasdash';
export const DEMO_FINGERPRINT = 'SHA256:DemoFingerprintOfAFictionalMachineOfNasDash';

export interface DemoMachine {
  name: string;
  address: string;
  username: string;
}

const CSI = '\x1b[';
const dim = (text: string) => `${CSI}2m${text}${CSI}0m`;
const accent = (text: string) => `${CSI}36m${text}${CSI}0m`;
const bold = (text: string) => `${CSI}1m${text}${CSI}0m`;

function hostname(machine: DemoMachine): string {
  return machine.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'demo';
}

function commands(machine: DemoMachine): Record<string, (args: string[]) => string> {
  const host = hostname(machine);
  return {
    help: () => [
      'This is a simulated shell: the public demo reaches no machine.',
      `Try: ${['ls', 'uptime', 'df -h', 'free -h', 'docker ps', 'uname -a', 'whoami', 'clear', 'exit'].map(accent).join('  ')}`,
    ].join('\r\n'),
    ls: () => [accent('backups'), accent('compose'), 'notes.txt', accent('scripts')].join('  '),
    pwd: () => `/home/${machine.username}`,
    whoami: () => machine.username,
    hostname: () => host,
    date: () => new Date().toString(),
    uptime: () => ` ${new Date().toTimeString().slice(0, 8)} up 41 days,  3:12,  1 user,  load average: 0.42, 0.37, 0.31`,
    'uname': args => args.includes('-a') ? `Linux ${host} 6.12.0-demo #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux` : 'Linux',
    df: () => [
      'Filesystem      Size  Used Avail Use% Mounted on',
      '/dev/nvme0n1p2  468G  121G  324G  28% /',
      '/dev/md0         22T   14T  8.0T  64% /mnt/storage',
    ].join('\r\n'),
    free: () => [
      '               total        used        free      shared  buff/cache   available',
      'Mem:            31Gi       9.4Gi        12Gi       212Mi       9.8Gi        21Gi',
      'Swap:          8.0Gi          0B       8.0Gi',
    ].join('\r\n'),
    docker: args => args[0] === 'ps' ? [
      'CONTAINER ID   IMAGE                       STATUS        NAMES',
      'a1f3c09d2b11   jellyfin/jellyfin:latest    Up 12 days    jellyfin',
      '7c2e5b8a90fe   linuxserver/sonarr:latest   Up 12 days    sonarr',
      '3be19f0c4d27   ghcr.io/nasdash/nasdash     Up 3 hours    nasdash',
    ].join('\r\n') : args[0] === 'compose' && args[1] ? dim('Simulated: nothing was changed.') : 'Usage:  docker ps',
    echo: args => args.join(' '),
    cat: args => args[0] === 'notes.txt' ? 'Everything here is fictional: this machine exists only in the demo.' : `cat: ${args[0] ?? ''}: No such file or directory`,
  };
}

/**
 * A line editor and a few commands. `write` receives what the terminal sends
 * (keystrokes, pastes) and returns what to draw; `ended` turns true on `exit`.
 */
export function createDemoShell(machine: DemoMachine) {
  const known = commands(machine);
  const prompt = () => `${accent(`${machine.username}@${hostname(machine)}`)}:${bold('~')}$ `;
  let line = '';
  let ended = false;

  const run = (input: string): string => {
    const [name, ...args] = input.trim().split(/\s+/);
    if (!name) return '';
    // A line prepared to go on without its terminal (`selfStop.ts`).
    if (name === '(') return '[1] 4242\r\n';
    if (name === 'clear') return `${CSI}2J${CSI}H`;
    if (name === 'exit') { ended = true; return 'logout\r\n'; }
    const command = known[name];
    return `${command ? command(args) : `${name}: command not found ${dim('(type help)')}`}\r\n`;
  };

  return {
    banner: `${dim(`Simulated session on ${machine.name} (${machine.address}) — public demo, no real machine.`)}\r\n${dim('Type help to see what it answers.')}\r\n\r\n${prompt()}`,
    get ended() { return ended; },
    write(data: string): string {
      let out = '';
      // Arrows and other keys sent as sequences mean nothing to this little shell.
      for (const char of data.replace(/\x1b(?:\[[0-9;?]*[ -/]*[@-~]|O.|.)/g, '')) {
        if (ended) break;
        if (char === '\r') {
          const result = run(line);
          line = '';
          out += `\r\n${result}${ended ? '' : prompt()}`;
          if (result.startsWith(`${CSI}2J`)) out = `${result}${prompt()}`;
        } else if (char === '\x7f' || char === '\b') {
          if (line) { line = line.slice(0, -1); out += '\b \b'; }
        } else if (char === '\x03') {
          line = '';
          out += `^C\r\n${prompt()}`;
        } else if (char === '\x0c') {
          out += `${CSI}2J${CSI}H${prompt()}${line}`;
        } else if (char >= ' ' && char !== '\x1b') {
          line += char;
          out += char;
        }
      }
      return out;
    },
  };
}

const JOURNAL: ((machine: DemoMachine) => string)[] = [
  () => 'systemd[1]: Started Daily apt download activities.',
  machine => `sshd[2214]: Accepted publickey for ${machine.username} from 192.0.2.10 port 51822 ssh2`,
  machine => `systemd-logind[318]: New session 42 of user ${machine.username}.`,
  () => 'CRON[2391]: (root) CMD (run-parts /etc/cron.hourly)',
  machine => `${hostname(machine)}[812]: health check answered in ${8 + Math.floor(Math.random() * 30)} ms`,
  machine => `${hostname(machine)}[812]: GET /api/status 200`,
  () => `${CSI}33msystemd-resolved[290]: Using degraded feature set UDP instead of UDP+EDNS0 for DNS server 192.0.2.1.${CSI}0m`,
  () => 'systemd[1]: logrotate.service: Deactivated successfully.',
  machine => `${hostname(machine)}[812]: cache cleaned: ${1 + Math.floor(Math.random() * 40)} entries removed`,
  () => `${CSI}1;31mkernel: demo: a fictional disk answered slowly, nothing to worry about${CSI}0m`,
];

/** The demo's system journal: invented lines, a new one now and then. Returns how to stop it. */
export function demoJournal(machine: DemoMachine, show: (text: string) => void): () => void {
  const line = (index: number, at: number) => `${new Date(at).toString().slice(4, 24).replace(/ \d{4} /, ' ')} ${hostname(machine)} ${JOURNAL[index % JOURNAL.length](machine)}\r\n`;
  const now = Date.now();
  let index = 0;
  let text = `${dim('Fictional logs: the public demo reaches no machine.')}\r\n`;
  for (; index < 40; index++) text += line(index * 7, now - (40 - index) * 47_000);
  show(text);
  const timer = setInterval(() => show(line(index++ * 7, Date.now())), 2_500);
  return () => clearInterval(timer);
}
