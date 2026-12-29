'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { DeviceSsh } from '@/lib/types';
import { CalmeField } from '@/components/shared/CalmeDialog';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { copyText } from '@/lib/clipboard';
import { useI18n } from '@/i18n/I18nProvider';
import { useHidden } from '@/hooks/useHidden';
import { DEMO_FINGERPRINT, DEMO_PUBLIC_KEY } from './demoShell';
import { Switch } from '@/components/ui/Checks';

/** What the fields hold while editing: the port as typed. */
export interface SshDraft {
  address: string;
  port: string;
  username: string;
  /** '' once forgotten (saved as such, so the server forgets it too). */
  hostKey?: string;
}

export const sshDraftOf = (ssh?: DeviceSsh): SshDraft | null =>
  ssh ? { address: ssh.address, port: String(ssh.port ?? 22), username: ssh.username, ...(ssh.hostKey ? { hostKey: ssh.hostKey } : {}) } : null;

/** The saved form; null when the fields are not filled in enough to connect. */
export function sshOf(draft: SshDraft): DeviceSsh | null {
  const port = Number(draft.port || 22);
  if (!draft.address.trim() || !draft.username.trim() || !Number.isInteger(port) || port < 1 || port > 65_535) return null;
  return { address: draft.address.trim(), port, username: draft.username.trim(), ...(draft.hostKey !== undefined ? { hostKey: draft.hostKey } : {}) };
}

/** The line to run once on the machine, under the account NasDash signs in with. */
export const authorizeCommand = (publicKey: string) =>
  `mkdir -p ~/.ssh && chmod 700 ~/.ssh && echo '${publicKey}' >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys`;

type Opens = 'logs' | 'all';
type TestResult = { ok: true; fingerprint: string } | { ok: false; message: string; fingerprint?: string };
export type TestState = { busy: true } | TestResult | null;
type Translate = ReturnType<typeof useI18n>['t'];

/**
 * Signs in once. With `wanted`, also checks that the machine really gives that
 * much: the line run on it, not the choice made here, is what decides.
 */
export async function testSsh(target: DeviceSsh, demoMode: boolean, t: Translate, wanted?: Opens): Promise<TestResult> {
  if (demoMode) {
    await new Promise(resolve => setTimeout(resolve, 500));
    return { ok: true, fingerprint: DEMO_FINGERPRINT };
  }
  try {
    const { only: _only, ...access } = target;
    const response = await fetch('/api/terminal/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...access, hostKey: target.hostKey || undefined, ...(wanted ? { probe: true } : {}) }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || typeof body.fingerprint !== 'string') return { ok: false, message: t(body.error ?? 'terminal.error.failed', { fingerprint: body.fingerprint ?? '' }) };
    if (wanted && body.opens !== wanted) return { ok: false, fingerprint: body.fingerprint, message: t(wanted === 'logs' ? 'widgets.proxmox.access.tooWide' : 'widgets.proxmox.access.tooNarrow') };
    return { ok: true, fingerprint: body.fingerprint };
  } catch {
    return { ok: false, message: t('terminal.error.unreachable') };
  }
}

/**
 * The terminal access of a machine, in its dialog: an address, a port and an
 * account. NasDash signs in with its own key, shown here with the command
 * that adds it on the machine; the test trusts the machine's fingerprint.
 */
export function MachineSshFields({ draft, onChange, demoMode, hint, keyNote, scope, opens, tests, title, command = authorizeCommand }: {
  draft: SshDraft | null;
  onChange: (draft: SshDraft | null) => void;
  demoMode: boolean;
  /** What the access is for, when it is not the Terminal widget alone. */
  hint?: string;
  /** Another way in to run the command (a container, from its Proxmox server). */
  keyNote?: string;
  /** Instead of "Terminal (SSH)", when it is not mainly one. */
  title?: string;
  /** What the access opens, chosen above the line to run. */
  scope?: React.ReactNode;
  /** That choice: the test checks the machine gives as much, and no more. */
  opens?: Opens;
  /** The last test, when the dialog runs one of its own (before saving). */
  tests?: [TestState, (state: TestState) => void];
  /** The line to run, when it is not the usual one. */
  command?: (publicKey: string) => string;
}) {
  const { t } = useI18n();
  const { hidden } = useHidden();
  const [publicKey, setPublicKey] = useState(demoMode ? DEMO_PUBLIC_KEY : '');
  const [keyError, setKeyError] = useState('');
  const [copied, setCopied] = useState(false);
  const own = useState<TestState>(null), [test, setTest] = tests ?? own;
  const enabled = draft !== null;
  // What was tested is not what is chosen any more.
  const [tested, setTested] = useState(opens);
  if (tested !== opens) { setTested(opens); if (!tests) setTest(null); }

  useEffect(() => {
    if (!enabled || demoMode || publicKey) return;
    let cancelled = false;
    fetch('/api/terminal/key', { cache: 'no-store' })
      .then(async response => {
        const body = await response.json().catch(() => ({}));
        if (cancelled) return;
        if (response.ok && typeof body.publicKey === 'string') setPublicKey(body.publicKey);
        else setKeyError(t(body.error ?? 'terminal.error.failed'));
      })
      .catch(() => { if (!cancelled) setKeyError(t('terminal.error.failed')); });
    return () => { cancelled = true; };
  }, [enabled, demoMode, publicKey, t]);

  const change = (patch: Partial<SshDraft>) => {
    if (!draft) return;
    setTest(null);
    // A new address or port is another machine until tested: its key is not trusted yet.
    const moved = (patch.address !== undefined && patch.address !== draft.address) || (patch.port !== undefined && patch.port !== draft.port);
    onChange({ ...draft, ...patch, ...(moved && draft.hostKey ? { hostKey: '' } : {}) });
  };

  const runTest = async () => {
    const target = draft && sshOf(draft);
    if (!target) return;
    setTest({ busy: true });
    const result = await testSsh(target, demoMode, t, opens);
    setTest(result);
    if (result.fingerprint) onChange({ ...draft, hostKey: result.fingerprint });
  };

  const copy = async () => {
    try {
      await copyText(command(publicKey));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch { /* The command stays selectable. */ }
  };

  const ready = draft ? sshOf(draft) !== null : false;
  return (
    <div className="ndc-ssh">
      <CalmeRow label={title ?? t('terminal.machine.title')} value={hint ?? t('terminal.machine.hint')}>
        <Switch
          checked={enabled}
          label={t('terminal.machine.title')}
          onChange={value => { setTest(null); onChange(value ? { address: '', port: '22', username: '' } : null); }}
        />
      </CalmeRow>
      {draft && (
        <>
          <div className="ndc-field-inline ndc-ssh-target">
            <CalmeField label={t('terminal.machine.address')} htmlFor="device-ssh-address">
              <input id="device-ssh-address" type={hidden ? 'password' : 'text'} className="nd-input" value={draft.address} onChange={event => change({ address: event.target.value })} placeholder={demoMode ? '192.0.2.60' : '192.168.1.20'} autoComplete="off" spellCheck={false} required />
            </CalmeField>
            <CalmeField label={t('terminal.machine.port')} htmlFor="device-ssh-port">
              <input id="device-ssh-port" type="number" min={1} max={65535} className="nd-input ndc-ssh-port" value={draft.port} onChange={event => change({ port: event.target.value })} />
            </CalmeField>
          </div>
          <CalmeField label={t('terminal.machine.username')} htmlFor="device-ssh-user">
            <input id="device-ssh-user" type="text" className="nd-input" value={draft.username} onChange={event => change({ username: event.target.value })} placeholder={t('terminal.machine.usernamePlaceholder')} autoComplete="off" spellCheck={false} required />
          </CalmeField>
          {scope}
          <div className="ndc-callout ndc-ssh-key">
            <span className="ndc-callout-title">{t('terminal.machine.keyTitle')}</span>
            <span className="ndc-callout-text">{t('terminal.machine.keyText')}</span>
            {publicKey ? (
              <>
                <code className="ndc-ssh-command">{command(publicKey)}</code>
                {keyNote && <span className="ndc-callout-text">{keyNote}</span>}
                <Button onClick={() => void copy()}>{copied ? <Check /> : <Copy />}{copied ? t('terminal.machine.copied') : t('terminal.machine.copy')}</Button>
              </>
            ) : (
              <span className="ndc-callout-text">{keyError || <Loader2 size={13} className="nd-spin" />}</span>
            )}
          </div>
          <div className="ndc-dlg-inline">
            <Button busy={test !== null && 'busy' in test} disabled={!ready || test !== null && 'busy' in test} onClick={() => void runTest()}>{t('terminal.machine.test')}</Button>
            {draft.hostKey && (
              <Button variant="link" onClick={() => { setTest(null); onChange({ ...draft, hostKey: '' }); }}>{t('terminal.machine.forget')}</Button>
            )}
          </div>
          {test && 'ok' in test && (
            <p className="ndc-dialog-hint" role="status" style={test.ok ? undefined : { color: 'var(--nd-red)' }}>
              {test.ok ? t('terminal.machine.testOk') : test.message}
            </p>
          )}
          <p className="ndc-dialog-hint ndc-ssh-fingerprint">
            {draft.hostKey ? t('terminal.machine.trusted', { fingerprint: draft.hostKey }) : t('terminal.machine.untrusted')}
          </p>
        </>
      )}
    </div>
  );
}
