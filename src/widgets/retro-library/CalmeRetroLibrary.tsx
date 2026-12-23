'use client';

import React, { useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import type { WidgetSettings } from '@/lib/pages/types';
import type { RetroGame, RetroLibrarySummary } from '@/lib/widgetData/contracts';
import { useI18n } from '@/i18n/I18nProvider';
import { useConfig } from '@/hooks/useConfig';
import { formatBytes } from '@/components/widgets/deviceReadings';
import { CalmeOrderList, CalmeRow, CalmeSlider } from '@/components/modals/settings/shared/CalmeControls';
import { CalmeField } from '@/components/shared/CalmeDialog';
import { KitWidget } from '@/components/widgets/content/KitWidget';
import { bounded, pick, useBoxWidth, useRelativeTime, useStableGrid } from '@/components/widgets/content/kit';
import { Backdrop, Fan } from '@/components/widgets/media/visual';
import { Segmented } from '@/components/ui/Choices';
import { Figure, Figures } from '@/components/ui/Parts';

const SHOWS = ['both', 'recent', 'platforms'] as const;
const DISPLAYS = ['covers', 'list'] as const;
export const RECENT = { min: 2, max: 24, default: 6 } as const;
/** Platforms shown as shelves with their covers (a widget setting); the others follow as text. */
export const SHELVES = { min: 0, max: 40, default: 4 } as const;
/** The slider goes up to every platform, so all of them can be shelves (one without covers shows its name and count). */
export const shelfLimit = (platforms: Platform[] | undefined) => Math.max(1, Math.min(SHELVES.max, platforms ? platforms.length : 12));

type Platform = RetroLibrarySummary['platforms'][number];
const ids = (value: unknown) => Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
/** The platforms in the order chosen in the settings (new ones after, by size), without the hidden ones unless asked. */
export function orderedPlatforms(platforms: Platform[], settings: WidgetSettings, withHidden = false): Platform[] {
  const order = ids(settings.platformOrder);
  const hidden = new Set(ids(settings.hiddenPlatforms));
  const rank = (platform: Platform) => { const index = order.indexOf(platform.id); return index < 0 ? order.length : index; };
  return platforms.map((platform, index) => ({ platform, index }))
    .sort((a, b) => rank(a.platform) - rank(b.platform) || a.index - b.index)
    .map(entry => entry.platform)
    .filter(platform => withHidden || !hidden.has(platform.id));
}

/** A cover through NasDash (an administrator's unsaved settings travel with it, like other widget images). */
function coverUrl(widgetId: string, cover: string, draft?: WidgetSettings): string {
  const query = new URLSearchParams({ widget: 'retro-library', widgetId, id: cover });
  if (draft) query.set('draft', JSON.stringify(draft));
  return `/api/widgets/kit/image?${query}`;
}

/**
 * RomM, laid out like the media library: the totals as figures, the biggest
 * platforms as shelves of their latest covers (the others as text), then the
 * games added last as covers or a list, like the reading widget.
 */
export default function CalmeRetroLibrary(props: { widgetId: string; settings: WidgetSettings; editMode: boolean; isVisible: boolean; onUpdateSettings: (settings: WidgetSettings) => void }) {
  const { t } = useI18n();
  return (
    <KitWidget<RetroLibrarySummary> widget="retro-library" refreshMs={300_000} skeleton={[40, 160, 120]} {...props}
      extraSettings={(draft, change, data) => {
        const covers = pick(draft.display, DISPLAYS, 'covers') === 'covers';
        const all = data ? orderedPlatforms(data.platforms, draft, true) : [];
        const limit = shelfLimit(data?.platforms);
        const hidden = new Set(ids(draft.hiddenPlatforms));
        const move = (index: number, direction: -1 | 1) => {
          const order = all.map(platform => platform.id);
          [order[index], order[index + direction]] = [order[index + direction], order[index]];
          change({ platformOrder: order });
        };
        const toggle = (id: string, on: boolean) => {
          const next = new Set(hidden);
          if (on) next.delete(id); else next.add(id);
          change({ hiddenPlatforms: next.size ? [...next] : null });
        };
        return (
        <>
          <CalmeRow label={t('widgets.retro.show')}>
            <Segmented label={t('widgets.retro.show')} value={pick(draft.show, SHOWS, 'both')} options={SHOWS.map(value => ({ value, label: t(`widgets.retro.show.${value}`) }))} onChange={value => change({ show: value === 'both' ? null : value })} />
          </CalmeRow>
          <CalmeRow label={t('widgets.display')}>
            <Segmented label={t('widgets.display')} value={pick(draft.display, DISPLAYS, 'covers')} options={DISPLAYS.map(value => ({ value, label: t(`widgets.reading.display.${value}`) }))} onChange={value => change({ display: value === 'covers' ? null : value })} />
          </CalmeRow>
          <CalmeRow label={t('widgets.retro.recentCount')} stacked>
            <CalmeSlider label={t('widgets.retro.recentCount')} min={RECENT.min} max={RECENT.max} step={1} value={bounded(draft.recent, RECENT.min, RECENT.max, RECENT.default)}
              onChange={value => change({ recent: value })} onCommit={value => change({ recent: value === RECENT.default ? null : value })} format={String} />
          </CalmeRow>
          {covers && (
            <CalmeRow label={t('widgets.retro.shelves')} info={t('widgets.retro.shelvesHint')} stacked>
              <CalmeSlider label={t('widgets.retro.shelves')} min={SHELVES.min} max={limit} step={1} value={Math.min(limit, bounded(draft.shelves, SHELVES.min, SHELVES.max, SHELVES.default))}
                onChange={value => change({ shelves: value })} onCommit={value => change({ shelves: value === SHELVES.default ? null : value })} format={String} />
            </CalmeRow>
          )}
          {all.length > 1 && (
            <CalmeField label={t('widgets.retro.platformsShown')}>
              <CalmeOrderList moveUpLabel={t('Monter')} moveDownLabel={t('Descendre')} onMove={move}
                  items={all.map(platform => ({ id: platform.id, label: platform.name, sub: platform.covers?.length ? t('widgets.retro.platformGames', { count: platform.games }) : `${t('widgets.retro.platformGames', { count: platform.games })} · ${t('widgets.retro.noCovers')}`, enabled: !hidden.has(platform.id), onToggle: (on: boolean) => toggle(platform.id, on) }))} />
            </CalmeField>
          )}
        </>
        );
      }}>
      {data => <Library data={data} widgetId={props.widgetId} settings={props.settings} />}
    </KitWidget>
  );
}

function Library({ data, widgetId, settings }: { data: RetroLibrarySummary; widgetId: string; settings: WidgetSettings }) {
  const { t, language } = useI18n();
  const { user } = useConfig();
  const [box, width] = useBoxWidth<HTMLDivElement>();
  const number = new Intl.NumberFormat(language);
  const size = data.totals.sizeBytes ? formatBytes(data.totals.sizeBytes, language).split(/\s/) : undefined;
  const show = pick(settings.show, SHOWS, 'both');
  const covers = pick(settings.display, DISPLAYS, 'covers') === 'covers';
  const recent = data.recent.slice(0, bounded(settings.recent, RECENT.min, RECENT.max, RECENT.default));
  const url = (cover: string) => coverUrl(widgetId, cover, user?.role === 'admin' ? settings : undefined);
  const shelves = bounded(settings.shelves, SHELVES.min, SHELVES.max, SHELVES.default);
  const platforms = orderedPlatforms(data.platforms, settings);
  // The first platforms in the chosen order, as many as asked; the others as text.
  const pictured = covers ? platforms.slice(0, shelves) : [];
  // As few lines as the width allows, filled evenly (four shelves where three fit: two by two).
  const fit = Math.max(1, Math.min(6, Math.floor((width + 12) / 230)));
  const columns = pictured.length ? Math.ceil(pictured.length / Math.ceil(pictured.length / fit)) : 1;
  // A still unfinished last line: its last shelf stretches over the free columns rather than standing alone.
  const spare = pictured.length % columns ? columns - (pictured.length % columns) : 0;
  const plain = platforms.filter(platform => !pictured.includes(platform)).slice(0, 12);
  return (
    <div className="ndw-kit ndw-retro" ref={box}>
      <Figures>
        <Figure size="l" value={number.format(data.totals.games)} label={t('widgets.retro.games')} />
        <Figure size="l" value={number.format(data.totals.platforms)} label={t('widgets.retro.platformsUnit')} />
        {data.totals.saves ? <Figure size="l" value={number.format(data.totals.saves)} label={t('widgets.retro.savesUnit')} /> : null}
        {size && <Figure size="l" tone="muted" value={size[0]} unit={size[1]} label={t('widgets.retro.sizeUnit')} />}
      </Figures>
      {show !== 'recent' && pictured.length > 0 && (
        <div className="ndw-mx-shelves is-small is-fill" style={{ '--ndw-cols': columns } as React.CSSProperties}>
          {pictured.map((platform, index) => {
            const urls = (platform.covers ?? []).map(url);
            return (
              <div key={platform.id} className={`ndw-mx-shelf ${urls.length ? '' : 'is-bare'}`} style={spare && index === pictured.length - 1 ? { gridColumn: `span ${spare + 1}` } : undefined}>
                <Backdrop src={urls[urls.length === 3 ? 1 : 0]} blur />
                {urls.length > 0 ? <span className="ndw-mx-fan" aria-hidden="true"><Fan urls={urls} /></span> : <PlatformLogo src={platform.logo && url(platform.logo)} />}
                <span className="ndw-mx-shelf-foot">
                  <span className="ndw-media-row-text"><span className="ndw-mx-title">{platform.name}</span></span>
                  <span className="ndw-mx-shelf-count">{number.format(platform.games)}</span>
                </span>
              </div>
            );
          })}
        </div>
      )}
      {show !== 'recent' && plain.length > 0 && (
        <ul className="ndw-retro-platforms" style={{ '--ndw-cols': Math.max(1, Math.min(6, Math.floor((width + 24) / 260))) } as React.CSSProperties}>
          {plain.map(platform => (
            <li key={platform.id} className="ndw-kit-row-head">
              <span className="ndw-kit-row-name" title={platform.name}>{platform.name}</span>
              <span className="ndw-kit-row-value">{number.format(platform.games)}</span>
            </li>
          ))}
        </ul>
      )}
      {show !== 'platforms' && recent.length > 0 && (
        <section className="ndw-read-section">
          <span className="ndw-mx-label">{t('widgets.retro.recent')}</span>
          {covers
            ? <Shelf games={recent} url={url} />
            : <ul className="ndw-read-list">{recent.map(game => <ListGame key={game.id} game={game} url={url} />)}</ul>}
        </section>
      )}
    </div>
  );
}

/** A shelf without covers: the platform's logo, else a gamepad. */
function PlatformLogo({ src }: { src?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span className="ndw-retro-logo" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- served by NasDash from RomM */}
      {src && failed !== src ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(src)} /> : <Gamepad2 />}
    </span>
  );
}

/** Covers that fill the line while they do not all fit, then keep their size (as in the reading widget). */
function Shelf({ games, url }: { games: RetroGame[]; url: (cover: string) => string }) {
  const [ref, style] = useStableGrid<HTMLUListElement>(games.length, 76, 112, 10);
  return <ul ref={ref} className="ndw-read-shelf" style={style}>{games.map(game => <Cover key={game.id} game={game} url={url} />)}</ul>;
}

function Art({ game, url }: { game: RetroGame; url: (cover: string) => string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="ndw-read-cover" aria-hidden="true">
      {game.cover && !failed
        // eslint-disable-next-line @next/next/no-img-element -- a cover relayed by NasDash, with a fallback
        ? <img src={url(game.cover)} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
        : <Gamepad2 size={16} />}
    </span>
  );
}

function Cover({ game, url }: { game: RetroGame; url: (cover: string) => string }) {
  return (
    <li className="ndw-read-item" title={[game.name, game.platform].filter(Boolean).join(' · ')}>
      <Art game={game} url={url} />
      <span className="ndw-read-text">
        <span className="ndw-read-title">{game.name}</span>
        {game.platform && <span className="ndw-media-sub">{game.platform}</span>}
      </span>
    </li>
  );
}

function ListGame({ game, url }: { game: RetroGame; url: (cover: string) => string }) {
  const ago = useRelativeTime();
  return (
    <li className="ndw-read-item" title={[game.name, game.platform].filter(Boolean).join(' · ')}>
      <Art game={game} url={url} />
      <span className="ndw-read-text">
        <span className="ndw-read-title">{game.name}</span>
        <span className="ndw-media-sub">{[game.platform, ago(game.addedAt)].filter(Boolean).join(' · ')}</span>
      </span>
    </li>
  );
}
