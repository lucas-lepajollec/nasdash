import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useConfig } from '@/hooks/useConfig';

import { useI18n } from '@/i18n/I18nProvider';
import { WidgetPlacementNote } from '../../shared/WidgetPlacementNote';
import { CalmeHeading, CalmeRow } from '../../shared/CalmeControls';
import { Segmented } from '@/components/ui/Choices';
import { IconButton } from '@/components/ui/Button';
import { Emoji } from '@/components/shared/Emoji';
import ConfirmModal from '@/components/modals/ConfirmModal';
import { placedCategories } from '@/lib/pages/placed';
import type { Category } from '@/lib/types';
import { usePages } from '@/providers/PagesProvider';

/** Shared options of the service categories, wherever they are placed. */
export function ServicesWidgetTab() {
  const { t } = useI18n();
  const { config, updateConfig, deleteCategory } = useConfig();
  const { pages } = usePages();
  const [removing, setRemoving] = useState<Category | null>(null);
  const placed = placedCategories(config?.categories ?? [], pages);
  const aside = (config?.categories ?? []).filter(category => !placed.includes(category));

  return (
    <div className="ndc-set-page">
      <WidgetPlacementNote type="service-category" />
      <section className="ndc-set-block">
        <CalmeHeading>{t('settings.calme.pings')}</CalmeHeading>
        <CalmeRow label={t('settings.services.underName')} info={t('settings.services.underNameHint')}>
          <Segmented
            label={t('settings.services.underName')}
            value={config?.settings?.showPingDetails ? 'ping' : 'address'}
            options={[
              { value: 'address', label: t('settings.services.underAddress') },
              { value: 'ping', label: t('settings.services.underPing') },
            ]}
            onChange={value => updateConfig({ showPingDetails: value === 'ping' })}
          />
        </CalmeRow>
        <CalmeRow label={t('settings.calme.pingDots')} info={t("Choisissez sur quelles layouts afficher les icônes de statut réseau.")}>
          <Segmented
            label={t('settings.calme.pingDots')}
            value={config?.settings?.pingIndicatorMode || 'all'}
            options={[
              { value: 'all', label: t('settings.calme.pingAll') },
              { value: 'standard_only', label: t('settings.calme.pingLists') },
              { value: 'none', label: t('settings.calme.pingNone') },
            ]}
            onChange={(val) => updateConfig({ pingIndicatorMode: val as 'none' | 'standard_only' | 'all' })}
          />
        </CalmeRow>
      </section>
      {aside.length > 0 && (
        <section className="ndc-set-block">
          <CalmeHeading info={t('settings.services.asideHint')}>{t('settings.services.aside')}</CalmeHeading>
          {aside.map(category => (
            <div key={category.id} className="ndc-lib-row ndc-lib-row--actions">
              <span className="ndc-lib-icon"><Emoji emoji={category.emoji} /></span>
              <span className="ndc-lib-name" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                <span>{t(category.title)}</span>
                <span className="ndc-set-list-sub">{category.services.map(service => service.name).join(', ') || t('pages.library.serviceCount', { count: 0 })}</span>
              </span>
              <IconButton label={t('widgets.list.remove', { name: t(category.title) })} size="m" tone="danger" onClick={() => setRemoving(category)}><Trash2 /></IconButton>
            </div>
          ))}
        </section>
      )}
      <ConfirmModal isOpen={removing !== null} onClose={() => setRemoving(null)} onConfirm={async () => { if (removing) await deleteCategory(removing.id); }}
        title={t('Supprimer la catégorie ?')} description={removing ? t('confirm.categoryDelete', { name: t(removing.title) }) : ''} />
    </div>
  );
}
