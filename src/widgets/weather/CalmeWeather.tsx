'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { useHidden } from '@/hooks/useHidden';
import { SetupGuide } from '@/components/integrations/SetupGuide';
import type { WidgetSettings } from '@/lib/pages/types';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { pick, WidgetSettingsButton } from '@/components/widgets/content/kit';
import { CalmeWidget } from '../calme';

const STYLES = ['inherit', 'minimal', 'currentOnly', 'default', 'extended'] as const;
import CalmeWeatherIcon from './CalmeWeatherIcon';
import { rainOf, skyOf, timeOfDay, useWeather, weatherLabelKey } from './useWeather';
import { Segmented } from '@/components/ui/Choices';
import { WidgetLoading, WidgetState } from '@/components/ui/WidgetState';

/**
 * Calme weather. Styles (the widget's own settings): "minimal" = temperature and sky,
 * "currentOnly" = plus details, "default" = plus 3 days, "extended" = plus
 * the next hours and 5 days. Narrow blocks drop the secondary parts instead
 * of squeezing them (container queries in design-calme.css). A quiet scene
 * behind follows the sky and the time of day at the location.
 */
export default function CalmeWeather({ editMode, isVisible = true, settings = {}, onUpdateSettings }: { editMode?: boolean; isVisible?: boolean; settings?: WidgetSettings; onUpdateSettings?: (settings: WidgetSettings) => void }) {
  const { t, locale } = useI18n();
  const { config } = useConfig();
  // Chosen in the widget; until then, the style once chosen for every weather widget.
  const styleOf = (from: WidgetSettings) => { const own = pick(from.style, STYLES, 'inherit'); return own === 'inherit' ? config?.settings?.weatherWidgetStyle || 'default' : own; };
  const style = styleOf(settings);
  const styleButton = editMode && onUpdateSettings ? (
    <WidgetSettingsButton title={t('widgets.settingsOf', { name: t('widget.weather.name') })} settings={settings} onSave={onUpdateSettings} shared={{ tab: 'widget-weather', label: t('widget.weather.name') }}>
      {(draft, change) => (
        <CalmeRow label={t('Style du Widget Météo')} stacked>
          <Segmented label={t('Style du Widget Météo')} value={styleOf(draft)}
            options={[{ value: 'minimal', label: t('settings.calme.weatherMinimal') }, { value: 'currentOnly', label: t('settings.calme.weatherNow') }, { value: 'default', label: t('settings.calme.weather3') }, { value: 'extended', label: t('settings.calme.weather5') }]}
            onChange={style => change({ style })} />
        </CalmeRow>
      )}
    </WidgetSettingsButton>
  ) : null;
  const { hide } = useHidden();
  const { locations, location, weather, loading, error, stale, previous, next } = useWeather(isVisible);
  const round = (value: number) => Math.round(value);

  if (!location) {
    return (
      <CalmeWidget title={t('widget.weather.name')} editMode={editMode}>
        {styleButton}
        <SetupGuide kind="weather" />
      </CalmeWidget>
    );
  }

  if (error || !weather) {
    return (
      <CalmeWidget title={t('widget.weather.name')} editMode={editMode}>
        {error
          ? <WidgetState error title={t('Erreur de chargement de la météo')} />
          : <WidgetLoading rows={[56, 34, 90]} />}
      </CalmeWidget>
    );
  }

  const sky = skyOf(weather.current.weather_code);
  const moment = timeOfDay(weather);
  const night = moment === 'night';
  const many = locations.length > 1;
  const days = style === 'extended' ? 5 : 3;
  const hourly = weather.hourly;
  const hours = (hourly?.temperature_2m ?? []).slice(0, 8);
  const low = Math.min(...hours), high = Math.max(...hours), span = high - low || 1;

  return (
    <CalmeWidget
      title={t('widget.weather.name')}
      editMode={editMode}
      aside={loading ? <span className="nd-spinner" style={{ width: 10, height: 10 }} /> : stale ? <span className="ndc-stale-dot" title={t('weather.stale')} aria-label={t('weather.stale')} /> : undefined}
    >
      {styleButton}
      <div className="ndc-weather" data-sky={sky} data-rain={rainOf(weather.current.weather_code)} data-time={moment} data-style={style}>
        <div className="ndc-weather-scene" aria-hidden="true">
          <span className="ndc-scene-light" />
          <span className="ndc-scene-stars" />
          <span className="ndc-scene-cloud ndc-scene-cloud--a" />
          <span className="ndc-scene-cloud ndc-scene-cloud--b" />
          <span className="ndc-scene-precip" />
          <span className="ndc-scene-flash" />
        </div>

        <div className="ndc-weather-main">
          {/* The sky is told by the icon; its name stays as a tooltip. */}
          <span className="ndc-weather-icon" title={t(weatherLabelKey(weather.current.weather_code))} role="img" aria-label={t(weatherLabelKey(weather.current.weather_code))}>
            <CalmeWeatherIcon code={weather.current.weather_code} night={night} size={38} animated />
          </span>
          <span className="ndc-weather-temp">{round(weather.current.temperature_2m)}°</span>
          {style !== 'minimal' && (
            <span className="ndc-weather-range">
              <span>↑ {round(weather.daily.temperature_2m_max[0])}°</span>
              <span>↓ {round(weather.daily.temperature_2m_min[0])}°</span>
            </span>
          )}
        </div>

        <div className="ndc-weather-line">
          {many && <IconButton label={t('weather.calme.previousPlace')} onClick={previous}><ChevronLeft /></IconButton>}
          <span className="ndc-weather-place" title={hide(location.name)}>{hide(location.name)}</span>
          {many && <IconButton label={t('weather.calme.nextPlace')} onClick={next}><ChevronRight /></IconButton>}
        </div>

        {(style === 'currentOnly' || style === 'extended') && (
          <div className="ndc-weather-details">
            {weather.current.apparent_temperature !== undefined && <span>{t('weather.calme.feelsLike', { value: round(weather.current.apparent_temperature) })}</span>}
            <span>{round(weather.current.wind_speed_10m)} km/h</span>
            <span>{weather.current.relative_humidity_2m} %</span>
          </div>
        )}

        {style === 'extended' && hourly && hours.length > 1 && (
          <div className="ndc-weather-hours" aria-label={t('weather.calme.nextHours')}>
            {hours.map((temp, index) => (
              <div key={hourly.time[index]} className="ndc-weather-hour">
                <span className={index === 0 ? 'ndc-weather-hour-now' : undefined}>{round(temp)}°</span>
                <span className={`ndc-weather-bar ${index === 0 ? 'ndc-weather-bar--now' : ''}`} style={{ height: `${8 + ((temp - low) / span) * 22}px` }} />
                <span>{new Date(hourly.time[index]).toLocaleTimeString(locale, { hour: '2-digit', hourCycle: 'h23' }).replace(/\D/g, '')}</span>
              </div>
            ))}
          </div>
        )}

        {(style === 'default' || style === 'extended') && (
          <div className="ndc-weather-days">
            {Array.from({ length: days }, (_, offset) => offset + 1).map(day => (
              <div key={weather.daily.time[day]} className="ndc-weather-day">
                <span className="ndc-weather-day-name">{new Date(weather.daily.time[day]).toLocaleDateString(locale, { weekday: 'short' }).replace('.', '')}</span>
                <CalmeWeatherIcon code={weather.daily.weather_code[day]} size={18} />
                <span className="ndc-weather-day-temps">
                  <span>{round(weather.daily.temperature_2m_max[day])}°</span>
                  <span className="ndc-weather-day-min">{round(weather.daily.temperature_2m_min[day])}°</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </CalmeWidget>
  );
}
