import { agentJournal, asRoot, LOGS_COMMAND, LOGS_SCRIPT } from './scripts';
import { TerminalError } from './ssh';
import type { TerminalMachine } from './machines';

/**
 * What is run on a machine once signed in (nothing: its own shell). A guest
 * of Proxmox reached through its server is entered from there: `pct` for a
 * container, the guest agent for the journal of a virtual machine.
 */

export function commandOf(machine: Pick<TerminalMachine, 'through' | 'ssh'>, kind: 'shell' | 'logs'): string | undefined {
  const { through } = machine;
  // An access to the logs alone: never a shell, and only what the server's script answers.
  if (machine.ssh.only === 'logs') {
    if (kind === 'shell') throw new TerminalError('notConfigured');
    return through ? `${LOGS_SCRIPT} ${through.kind === 'lxc' ? 'lxc' : 'qemu'} ${Math.trunc(through.vmid)}` : LOGS_SCRIPT;
  }
  if (!through) return kind === 'logs' ? LOGS_COMMAND : undefined;
  if (!Number.isSafeInteger(through.vmid)) throw new TerminalError('unknownMachine');
  if (through.kind === 'lxc') return asRoot(kind === 'logs' ? `pct exec ${through.vmid} -- ${LOGS_COMMAND}` : `pct enter ${through.vmid}`);
  // No shell through the agent: a virtual machine's terminal needs an access of its own.
  if (kind === 'shell') throw new TerminalError('notConfigured');
  return asRoot(agentJournal(String(through.vmid)));
}
