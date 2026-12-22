'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';

/** The dashboard itself failed (one widget alone is kept to itself, see `WidgetBoundary`). */
export default function DashboardError({ error }: { error: Error }) {
  const { t } = useI18n();
  useEffect(() => { console.error('[NASDASH] The dashboard stopped:', error); }, [error]);
  return (
    <main className="nd-app-error" role="alert">
      <h1>{t('errors.app.title')}</h1>
      <p>{t('errors.app.text')}</p>
      <code>{error.message}</code>
      <Button variant="primary" onClick={() => window.location.reload()}>{t('errors.app.reload')}</Button>
    </main>
  );
}
