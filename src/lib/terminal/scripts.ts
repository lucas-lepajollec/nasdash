/**
 * What NasDash runs on a machine to read its logs, and what a Proxmox server
 * is asked to install for it. Plain texts: the browser shows them.
 */

/**
 * The system journal, live: systemd's when it holds something, or the classic
 * file of the systems without it (Alpine…) or whose journal does not run
 * (some containers). A machine that keeps neither ends at once without a word:
 * the browser says why. `sh -c` because the account's shell may be another one.
 */
export const LOGS_COMMAND = `sh -c 'if [ -n "$(journalctl -n 1 -q --no-pager 2>/dev/null)" ]; then exec journalctl -n 200 -f --no-pager; fi; for file in /var/log/syslog /var/log/messages; do if [ -s "$file" ] && [ -r "$file" ]; then exec tail -n 200 -f "$file"; fi; done; if [ -n "$(ls /run/log/journal/*/*.journal /var/log/journal/*/*.journal 2>/dev/null)" ]; then exec journalctl -n 200 -f --no-pager; fi'`;

/** Proxmox's tools are root's: another account goes through sudo, never asking for a password. */
export const asRoot = (command: string) => `PATH="$PATH:/usr/sbin:/sbin"; if [ "$(id -u)" = 0 ]; then root=; else root="sudo -n"; fi; exec $root ${command}`;

/**
 * The guest agent runs a command and answers when it is over: the journal is
 * asked again every few seconds, from where it was left (its cursor). Perl,
 * because Proxmox itself is written in it. No single quote in it.
 */
const AGENT_JOURNAL = String.raw`$| = 1; binmode STDOUT, ":encoding(UTF-8)"; my $vmid = shift; my $cursor = "";
while (1) {
  open(my $answer, "-|", "qm", "guest", "exec", $vmid, "--timeout", "20", "--", "journalctl", "--no-pager", "--show-cursor", $cursor ne "" ? "--after-cursor=$cursor" : ("-n", "200")) or exit 1;
  binmode $answer; my $json = do { local $/; <$answer> }; close $answer; exit 1 if $?;
  my $text = eval { decode_json($json)->{"out-data"} }; $text = "" unless defined $text;
  $cursor = $1 if $text =~ s/^-- cursor: (.*)\n?\z//m;
  $text =~ s/^-- .* --\n//mg;
  print $text; sleep 3;
}`;

/** Follows the journal of a virtual machine, from its server. */
export const agentJournal = (vmid: string) => `perl -MJSON::PP -e '${AGENT_JOURNAL}' ${vmid}`;

/** What a key limited to the logs may ask, and where the server keeps the script that answers it. */
export const LOGS_SCRIPT = 'nasdash-logs';
const LOGS_SCRIPT_PATH = `/usr/local/bin/${LOGS_SCRIPT}`;

/**
 * The server itself holds NasDash to the logs: this script is the only thing
 * its key can start (`command=` in authorized_keys), whatever NasDash, or
 * someone in its place, asks for.
 */
export const LOGS_SCRIPT_TEXT = `#!/bin/sh
# NasDash reads system logs through this script. Its key can start nothing else here.
set -f
set -- $SSH_ORIGINAL_COMMAND
PATH="$PATH:/usr/sbin:/sbin"
if [ "$(id -u)" = 0 ]; then root=; else root="sudo -n"; fi
case "$3" in *[!0-9]*) exit 1 ;; esac
case "$1 $2" in
  "${LOGS_SCRIPT} ") exec $root ${LOGS_COMMAND} ;;
  "${LOGS_SCRIPT} lxc") exec $root pct exec "$3" -- ${LOGS_COMMAND} ;;
  "${LOGS_SCRIPT} qemu") exec $root ${agentJournal('"$3"')} ;;
esac
echo "This key only reads logs." >&2
exit 1`;

/**
 * The lines to run once on a Proxmox server. NasDash's key replaces the one
 * it may already have there: a former, wider line would otherwise win.
 */
export function serverCommand(publicKey: string, logsOnly: boolean): string {
  const line = logsOnly ? `restrict,pty,command="${LOGS_SCRIPT_PATH}" ${publicKey}` : publicKey;
  const keys = '~/.ssh/authorized_keys', before = '~/.ssh/authorized_keys.before-nasdash';
  return [
    ...(logsOnly ? [`cat > ${LOGS_SCRIPT_PATH} <<'NASDASH'\n${LOGS_SCRIPT_TEXT}\nNASDASH`, `chmod 755 ${LOGS_SCRIPT_PATH}`] : []),
    `mkdir -p ~/.ssh && chmod 700 ~/.ssh && touch ${keys} && cp ${keys} ${before}`,
    `(grep -vF '${publicKey.split(' ')[1]}' ${before}; echo '${line}') > ${keys}`,
    `chmod 600 ${keys}`,
  ].join('\n');
}
