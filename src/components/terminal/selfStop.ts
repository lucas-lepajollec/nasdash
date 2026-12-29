/**
 * A command that stops NasDash, typed in NasDash's own terminal: the terminal
 * closes with it, its shell hangs up, and the command dies halfway (Docker
 * Compose then leaves the new container created but not started). Recognised
 * before it runs from the line on screen, whose prompt or title usually tells
 * the folder; nothing is recognised that names NasDash nowhere.
 */

const STOPS = /\b(?:docker|podman)(?:[ \t]+|-)compose\b[^|;&]*[ \t](?:up|down|restart|stop|kill|rm)\b|\b(?:docker|podman)[ \t]+(?:container[ \t]+)?(?:stop|restart|kill|rm)\b/;
/** Already on its own: it goes on when the terminal closes. */
const DETACHED = /\b(?:setsid|nohup|systemd-run|tmux|screen)\b|\btrap[ \t]+(?:''|"")[ \t]+(?:SIG)?HUP\b|(?:^|[^&])&[ \t]*$/;

export const goesOnAlone = (line: string) => DETACHED.test(line);

export function stopsNasDash(line: string, title = ''): boolean {
  return STOPS.test(line) && !goesOnAlone(line) && /nasdash/i.test(`${line}\n${title}`);
}

/** What makes a line go on without its terminal: it no longer hears it close, runs in the background and writes to a file. */
export const LOG_FILE = 'nasdash-update.log';
const BEFORE = "( trap '' HUP; ", AFTER = ` ) >~/${LOG_FILE} 2>&1 </dev/null &`;
/** Wraps the line being typed where it is (Ctrl-A, Ctrl-E: start and end of line), without running it. */
export const WRAP_KEYS = `\x01${BEFORE}\x05${AFTER}`;
export const wrapped = (command: string) => `${BEFORE}${command}${AFTER}`;

/** The line being typed as this keyboard sent it: what the screen may not show yet. */
export function typedLine(before: string, data: string): string {
  let line = before;
  // Keys sent as sequences (arrows, a paste's marks) are not text.
  for (const char of data.replace(/\x1b(?:\[[0-9;?]*[ -/]*[@-~]|O.|.)/g, '')) {
    if (char === '\r' || char === '\n' || char === '\x03' || char === '\x15') line = '';
    else if (char === '\x7f' || char === '\b') line = line.slice(0, -1);
    else if (char >= ' ') line += char;
  }
  return line.slice(-2000);
}
