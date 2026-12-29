'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from 'lucide-react';
import { CalmeRow, CalmeSlider } from '@/components/modals/settings/shared/CalmeControls';
import { Segmented } from '@/components/ui/Choices';
import { Switch } from '@/components/ui/Checks';
import { bounded, pick } from '@/components/widgets/content/kit';
import { useI18n } from '@/i18n/I18nProvider';
import type { WidgetSettings } from '@/lib/pages/types';
import type { LogLine } from './logText';
import { AutoScrollSwitch, TerminalBackgroundField, terminalBackgroundOf, type TerminalBackground } from './TerminalControls';

/**
 * Logs inside a widget: one drawing for a container's, a virtual machine's
 * and a server's, with the same settings.
 */

const HEIGHT = { min: 120, max: 1200, step: 20, default: 400 } as const;
const SIZES = ['s', 'm'] as const;

export interface LogLook { background: TerminalBackground; height: number; size: (typeof SIZES)[number]; wrap: boolean }
export const logLookOf = (settings: WidgetSettings): LogLook => ({
  background: terminalBackgroundOf(settings),
  height: bounded(settings.height, HEIGHT.min, HEIGHT.max, HEIGHT.default),
  size: pick(settings.logSize, SIZES, 's'),
  wrap: settings.logWrap !== false,
});
export const showsLogs = (settings: WidgetSettings) => settings.logs !== false;

/** Whether logs are shown, and how, for a widget's settings dialog; `children` is what only this widget has. */
export function LogFields({ draft, change, children }: { draft: WidgetSettings; change: (patch: WidgetSettings) => void; children?: React.ReactNode }) {
  const { t } = useI18n();
  const look = logLookOf(draft);
  return (
    <>
      <CalmeRow label={t('logs.show')} info={t('logs.showHint')}><Switch label={t('logs.show')} checked={showsLogs(draft)} onChange={on => change({ logs: on ? null : false })} /></CalmeRow>
      {showsLogs(draft) && (
        <>
          <CalmeRow label={t('logs.height')} info={t('logs.heightHint')} stacked>
            <CalmeSlider label={t('logs.height')} min={HEIGHT.min} max={HEIGHT.max} step={HEIGHT.step} value={look.height} onChange={height => change({ height })} onCommit={height => change({ height: height === HEIGHT.default ? null : height })} format={value => `${value} px`} />
          </CalmeRow>
          <TerminalBackgroundField draft={draft} change={change} />
          <CalmeRow label={t('logs.size')} stacked>
            <Segmented label={t('logs.size')} value={look.size} options={SIZES.map(value => ({ value, label: t(`logs.size.${value}`) }))} onChange={size => change({ logSize: size === 's' ? null : size })} />
          </CalmeRow>
          <CalmeRow label={t('logs.wrap')} info={t('logs.wrapHint')}><Switch label={t('logs.wrap')} checked={look.wrap} onChange={on => change({ logWrap: on ? null : false })} /></CalmeRow>
          {children}
        </>
      )}
    </>
  );
}

/** The heading over logs. */
export function LogsHead({ children }: { children?: React.ReactNode }) {
  const { t } = useI18n();
  return <div className="nd-terminal-head"><span className="nd-terminal-title"><Terminal size={12} /> {t('Logs')}</span>{children && <span className="nd-terminal-tools">{children}</span>}</div>;
}

/** The lines, following the latest until scrolled up by hand. */
export function LogView({ lines, look, empty, over }: { lines: readonly LogLine[]; look: LogLook; /** Said while there is no line. */ empty: React.ReactNode; /** Under the last lines (why it stopped…). */ over?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [follow, setFollow] = useState(true);
  useEffect(() => { if (follow && box.current) box.current.scrollTop = box.current.scrollHeight; }, [lines, follow, look.height, look.size, look.wrap]);
  return (
    <div data-no-widget-drag>
      <LogsHead><AutoScrollSwitch checked={follow} onChange={setFollow} /></LogsHead>
      <div className="nd-log">
        <div ref={box} className={`nd-terminal is-${look.background} is-size-${look.size} ${look.wrap ? '' : 'is-nowrap'}`} style={{ maxHeight: look.height }}
          onScroll={event => { const { scrollTop, scrollHeight, clientHeight } = event.currentTarget; setFollow(scrollHeight - scrollTop - clientHeight < 40); }}>
          {lines.length === 0 ? <span className="nd-log-empty">{empty}</span>
            : lines.map(line => <span key={line.id} className={`nd-terminal-line ${line.tone ? `nd-terminal-line--${line.tone}` : ''}`}>{line.text}{'\n'}</span>)}
        </div>
        {over}
      </div>
    </div>
  );
}
