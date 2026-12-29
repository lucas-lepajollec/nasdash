'use client';

import React, { useState } from 'react';
import { CalmeDialog, CalmeField } from '@/components/shared/CalmeDialog';
import { Segmented } from '@/components/ui/Choices';
import { serverCommand } from '@/lib/terminal/scripts';
import { MachineSshFields, sshDraftOf, sshOf, testSsh, type SshDraft, type TestState } from '@/components/terminal/MachineSshFields';
import { Button } from '@/components/ui/Button';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { demoFetch } from '@/lib/demoTransport';
import { guestAccessId, isNodeTarget, nodeTarget } from '@/lib/terminal/machines';
import { CheckRow } from '@/components/ui/Checks';
import { DialogPortal } from '@/widgets/devices/ColorDialog';

/**
 * Terminal access to a Proxmox server, or to one of its virtual machines or
 * containers: Proxmox gives its address, NasDash then signs in over SSH with
 * its own key, as for the user's machines. The terminal and the system logs
 * both use it. One access to a server serves everything that runs on it.
 */
export function GuestAccessDialog({ integrationId, guest, name, addresses = [], others = [], onClose }: {
  integrationId: string;
  guest: string;
  name: string;
  addresses?: readonly string[];
  /** The other servers of the cluster, which can be given the same access at once. */
  others?: readonly { id: string; address?: string }[];
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { config, refresh } = useConfig();
  const saved = config?.guestAccess?.find(item => item.id === guestAccessId(integrationId, guest));
  const [draft, setDraft] = useState<SshDraft | null>(() => sshDraftOf(saved?.ssh) ?? { address: addresses[0] ?? '', port: '22', username: 'root' });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const tests = useState<TestState>(null);
  /** What was refused by the server: saved as it is if asked again. */
  const [refused, setRefused] = useState('');
  const container = guest.startsWith('lxc.'), server = isNodeTarget(guest);
  // The least first: a terminal is asked for, never assumed.
  const [logsOnly, setLogsOnly] = useState(server && (saved ? saved.ssh.only === 'logs' : true));
  const [together, setTogether] = useState(true);
  const rest = others.filter(node => node.address && !config?.guestAccess?.some(item => item.id === guestAccessId(integrationId, nodeTarget(node.id))));

  const save = async () => {
    const target = draft ? sshOf(draft) : null, only = logsOnly ? { only: 'logs' as const } : {};
    let ssh = target && { ...target, ...only };
    if (draft && !ssh) { setFailed(t('terminal.machine.incomplete')); return; }
    setBusy(true);
    setFailed('');
    // A new access is tried before it is saved: what is wrong is said here, where it can be put right.
    const asked = JSON.stringify(ssh), before = sshDraftOf(saved?.ssh), known = before && JSON.stringify({ ...sshOf(before), ...(saved?.ssh.only ? { only: saved.ssh.only } : {}) }) === asked;
    if (ssh && !known && refused !== asked) {
      const result = await testSsh(ssh, config?.demoMode === true, t, server ? (logsOnly ? 'logs' : 'all') : undefined);
      if (!result.ok) { tests[1](result); setRefused(asked); setBusy(false); return; }
      ssh = { ...ssh, hostKey: result.fingerprint };
    }
    try {
      const put = async (target: string, called: string, access: typeof ssh) => {
        const response = await demoFetch('/api/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'guestAccess', integrationId, guest: target, name: called, ssh: access }) });
        if (!response.ok) throw new Error();
      };
      await put(guest, name, ssh);
      if (ssh && together) for (const node of rest) await put(nodeTarget(node.id), node.id, { address: node.address!, ...(ssh.port ? { port: ssh.port } : {}), username: ssh.username, ...(ssh.only ? { only: ssh.only } : {}) });
      await refresh();
      onClose();
    } catch {
      setFailed(t('widgets.proxmox.access.failed'));
      setBusy(false);
    }
  };

  const current = draft && sshOf(draft), insists = !!refused && !!current && refused === JSON.stringify({ ...current, ...(logsOnly ? { only: 'logs' } : {}) });

  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog dialogRef={ref} label={t('widgets.proxmox.access.title', { name })} title={t('widgets.proxmox.access.title', { name })} width={480} onClose={onClose}
          footer={<>
            <Button onClick={onClose} disabled={busy}>{t('Annuler')}</Button>
            <Button variant="primary" busy={busy} disabled={!draft && !saved} onClick={() => void save()}>{t(insists ? 'widgets.proxmox.access.saveAnyway' : 'Enregistrer')}</Button>
          </>}>
          <MachineSshFields draft={draft} onChange={setDraft} demoMode={config?.demoMode === true}
            title={server ? t('widgets.proxmox.access.ssh') : undefined}
            tests={tests}
            opens={server ? (logsOnly ? 'logs' : 'all') : undefined}
            command={server ? key => serverCommand(key, logsOnly) : undefined}
            scope={server ? (
              <CalmeField label={t('widgets.proxmox.access.scope')} info={t('widgets.proxmox.access.scopeHint')}>
                <Segmented label={t('widgets.proxmox.access.scope')} value={logsOnly ? 'logs' : 'all'} onChange={value => { setLogsOnly(value === 'logs'); tests[1](null); }}
                  options={[{ value: 'logs', label: t('widgets.proxmox.access.scope.logs') }, { value: 'all', label: t('widgets.proxmox.access.scope.all') }]} />
              </CalmeField>
            ) : undefined}
            hint={t(server ? 'widgets.proxmox.access.serverHint' : 'widgets.proxmox.access.hint')} keyNote={container ? t('widgets.proxmox.access.container', { command: `pct enter ${guest.slice(4)}` }) : server && others.length ? t('widgets.proxmox.access.everyServer') : undefined} />
          {draft && rest.length > 0 && <CheckRow checked={together} onChange={() => setTogether(!together)}>{t('widgets.proxmox.access.others', { names: rest.map(node => node.id).join(', ') })}</CheckRow>}
          {failed && <p className="ndc-dialog-hint" role="alert" style={{ color: 'var(--nd-red)' }}>{failed}</p>}
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}
