import React from 'react';
import { useConfig } from '@/hooks/useConfig';
import CustomSelect from '../../../../shared/CustomSelect';
import { useI18n } from '@/i18n/I18nProvider';
import { WidgetPlacementNote } from '../../shared/WidgetPlacementNote';
import { CalmeRow } from '../../shared/CalmeControls';

export function ClockWidgetTab() {
  const { t } = useI18n();
  const { config, updateConfig } = useConfig();
  const clockTimezone = config?.settings?.clockTimezone || '';

  return (
    <div className="ndc-set-page">
      <WidgetPlacementNote type="clock" />
      <section className="ndc-set-block">
        <CalmeRow label={t("Fuseau Horaire")} info={t("Spécifiez le fuseau horaire de l&apos;horloge. Laissez vide pour utiliser l&apos;heure locale.")}>
          <div style={{ width: 240 }}>
            <CustomSelect
              ariaLabel={t("Fuseau Horaire")}
              value={clockTimezone || ''}
              onChange={async (val) => { await updateConfig({ clockTimezone: val }); }}
              options={[
                { value: '', label: t("Heure locale (Défaut)") },
                ...(Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone').map(tz => ({ value: tz, label: tz.replace('_', ' ') })) : []),
              ]}
            />
          </div>
        </CalmeRow>
      </section>
    </div>
  );
}
