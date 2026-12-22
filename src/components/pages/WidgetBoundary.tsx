'use client';

import React from 'react';
import { RotateCcw } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { getWidgetCatalogEntry } from '@/lib/widgets/catalog';

/**
 * Keeps a widget that fails to itself: the others stay on screen, and this
 * one can be started again (or removed, in edit mode). Changing its settings
 * also starts it again.
 */
export class WidgetBoundary extends React.Component<{ type: string; settings: unknown; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error(`[NASDASH] The "${this.props.type}" widget stopped:`, error);
  }

  componentDidUpdate(previous: { settings: unknown }) {
    if (this.state.failed && previous.settings !== this.props.settings) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? <WidgetFailure type={this.props.type} onRetry={() => this.setState({ failed: false })} /> : this.props.children;
  }
}

function WidgetFailure({ type, onRetry }: { type: string; onRetry: () => void }) {
  const { t } = useI18n();
  const name = getWidgetCatalogEntry(type)?.nameKey;
  return (
    <div className="ndc-box nd-widget-failure" role="alert">
      <span>{name && <strong>{t(name)}</strong>} {t('pages.widget.failed')}</span>
      <button type="button" className="nd-btn" onClick={onRetry} data-no-widget-drag><RotateCcw size={12} aria-hidden="true" /> {t('pages.widget.failedRetry')}</button>
    </div>
  );
}
