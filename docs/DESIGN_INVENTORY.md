# Design inventory

Every kind of element the interface draws, and the few that are one of a kind.
Working list of the harmonisation: one part at a time, over the whole app. Rules
of the finished parts are in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

Made on 2026-12-22 from the source and the running demo (pages, editing, widget
styles, dialogs, settings, phone, sign-in and first-run guide). "Variants" counts
the classes that draw the element today.

1. **Text**: done.

## 2. Buttons

| Element | Variants | Proposed models | Drawn by |
| --- | --- | --- | --- |
| Text buttons | 23 | main, secondary, quiet, danger, link | `nd-btn-accent` `nd-btn` `nd-btn-compact` `ndc-btn-danger` `ndc-danger-ghost` `nd-btn-danger` `ndc-text-button` `ndc-link` `ndc-backups-more` `ndw-upd-more` `ndc-cal-today` `ndc-suggestion` `ndw-todo-add-button` `nd-page-editor-add` `nd-page-editor-magnet` `ndw-act` `nd-hw-user` `nd-hw-logout` `ndc-action--buttons` `ndw-mx-health-toggle` `ndc-welcome-action` `nd-demo-look` `nd-demo-chip-open` |
| Icon buttons | 31 | three sizes, plus the round play button | `ndc-icon-button` `nd-action-icon` `nd-page-icon-button` `ndc-title-eye` `ndw-terminal-action` `ndc-ctr-action` `ndc-host-tool` `ndw-mx-dl-action` `ndw-timer-main` `ndw-timer-reset` `ndw-music-play` `ndw-media-scroll` `ndw-slide-arrow` `ndw-chip-arrow` `ndw-chip-remove` `ndw-todo-remove` `ndw-notes-edit` `ndc-settings-close` `nd-settings-sidebar-close-btn` `nd-mhead-button` `nd-header-tab-rename` `nd-header-tab-delete` `ndc-action-icon` `ndw-music-search-toggle` `nd-demo-chip-reset` `nd-page-empty-plus` `ndc-color-remove` `ndc-wallpaper-remove` `ndc-clearable-button` `ndc-page-search-clear` `nd-mobile-order-eye` |

## 3. Tabs and choices

| Element | Variants | Proposed models | Drawn by |
| --- | --- | --- | --- |
| Tabs and navigation | 12 | pages, tabs of a widget, side menu | `nd-header-tab-link` `nd-header-tab-more` `nd-docker-tab` `ndw-tab` `ndw-mx-tabs>button` `nd-dock-item` `ndc-settings-nav-item` `ndw-step` `nd-sheet-page` `nd-hw-menu--pill` `nd-hw-menu--segmented` `nd-hw-menu--icons` |
| Pick one of several | 20 | segmented bar, chips, preview cards, colours | `ndc-seg` `ndc-range` `ndw-range` `ndc-chip` `ndw-chip` `ndw-market-chip` `ndc-pick` `ndw-style-option` `ndc-theme` `ndc-icon-style` `nd-menu-style` `nd-page-library-card` `nd-page-mobile-switch` `ndc-swatch` `ndc-wallpaper` `ndc-color-choice` `ndw-symbol-chip` `ndw-media-shelf-pick` `ndw-wallpaper` `ndc-maplist-link` |
| Switches and boxes | 8 | switch, box, round box | `ndc-switch` `ndc-checkbox` `ndc-check-row` `nd-docker-resource-checkbox` `ndw-todo-check` `ndc-radio` `nd-page-library-check` `ndc-inline-switch` |

## 4. Fields and settings

| Element | Variants | Proposed models | Drawn by |
| --- | --- | --- | --- |
| Fields | 23 | field, search, long text, file drop | `nd-input` `nd-search` `ndc-settings-search` `ndc-page-search` `ndw-bookmark-search` `nd-docker-resource-search` `nd-page-library-search` `ndc-market-search` `ndw-music-searchbar` `nd-hw-search` `ndw-todo-add` `ndw-timer-custom` `ndw-note-editor` `ndc-title-input` `ndc-code` `nd-input` (textarea) `ndc-password` `ndc-emoji-input` `ndc-report-drop` `ndc-logo-field` `nd-header-tab-input` `ndw-pxy-name-input` `ndc-source-form` |
| Drop-down lists | 6 | one | `nd-custom-select` `ndc-task-select` `ndc-dlg-select` `ndc-hosts--select` `ndw-terminal-machine` `nd-custom-select-menu` |
| Sliders | 2 | one | `ndc-slider` `ndw-music-seek` |
| Setting rows | 20 | one setting, editable list, ordered list | `ndc-set-row` `ndc-field-block` `ndc-set-heading` `ndc-order-item` `ndc-set-list-row` `ndc-set-list-item` `ndc-dlg-metric` `ndc-task-row` `ndc-access` `ndc-backup` `ndc-lib-row` `ndc-inline-row` `ndw-api-field` `nd-page-settings-item` `nd-mobile-order-row` `nd-menu-group` `ndc-bookmark-row` `ndc-source-row` `ndc-host` `ndc-event-row` |

## 5. Rows, states and badges

| Element | Variants | Proposed models | Drawn by |
| --- | --- | --- | --- |
| List rows | 35 | plain row, row with a picture | `ndc-mesh-device` `ndc-ctr` `ndc-action--list` `ndc-cal-event` `ndw-kit-row` `ndw-upd-row` `ndw-cert-row` `ndw-req-row` `ndw-notif-row` `ndw-read-item` `ndw-todo-list>li` `ndw-pxy-machine` `ndw-uptime-row` `ndw-media-row` `ndw-mx-qrow` `ndw-mx-approw` `ndw-mx-line` `ndw-mx-dl` `ndw-mx-qitem` `ndw-market-row` `ndw-market-bar-row` `ndw-rss-row` `ndw-rss-headline` `ndw-music-next-row` `ndw-game` `ndw-bookmark` `nd-service` `nd-port-row` `ndc-fleet-row` `ndw-dns-barrow` `ndw-repo-list>*` `ndc-maplist-node` `ndw-api-list>li` `ndc-m--bar` `ndw-notif-step` |
| Tables | 3 | one | `nd-docker-resource-table` `ndw-api-table` `ndw-pxy-table` |
| States | 20 | a dot, a dot with a word | `nd-status-dot` `ndc-dot` `ndc-dev-id>*` `ndc-net-state` `ndw-uptime-dot` `ndw-pxy-dot` `ndw-terminal-dot` `ndw-notif-mark` `ndw-kit-state` `ndw-ups-state` `ndw-vpn-state` `ndw-dns-status` `ndc-int-state` `ndc-setup-state` `ndw-req-status` `ndw-mx-state` `ndc-dev-status` `ndw-media-fresh` `ndc-stale-dot` `nd-page-editor-dot` |
| Badges and counts | 20 | badge, count, badge on a picture | `ndc-tag` `nd-page-badge` `nd-page-library-badge` `nd-demo-badge` `nd-port-tag` `nd-port-pill` `nd-port-protocol` `ndw-pxy-chip` `ndw-media-episodes` `ndw-mx-thumb-time` `ndw-mx-rail-day` `ndc-field-count` `ndw-change` `ndc-order-index` `ndc-setup-number` `ndw-step-mark` `ndw-upd-level` `nd-docker-resource-badge` `ndw-api-path-chip` `ndc-tag--page` |
| Pagers | 6 | one, plus the dots on phones | `ndw-pager` `ndc-pager` `ndw-list-pager` `nd-docker-resource-pagination` `ndw-viewer-count` `nd-page-dots` |
| Move handles | 10 | one | `ndc-fleet-grip` `ndc-m-drag` `ndc-group-drag` `nd-service-drag-handle` `nd-page-resize` `nd-mobile-order-handle` `ndc-action-grip` `ndc-bookmark-grip` `ndc-map-handle` `ndc-order-moves` |

## 6. Bars and charts

| Element | Variants | Proposed models | Drawn by |
| --- | --- | --- | --- |
| Bars and rings | 14 | bar, ring | `ndc-usage` `ndw-media-progress` `ndw-mx-track` `ndw-dns-meter` `ndw-dns-share-line` `ndw-cert-bar` `ndc-m--bar` `ndw-mx-progress` `ndw-market-bar-track` `ndc-ring` `ndw-mx-ring` `ndw-music-genre-bar` `ndw-read-item` `ndw-ups-line` |
| Charts | 11 | curve, bars; same axes, legend and bubble | `ndc-chart` `ndc-spark` `ndw-mx-area` `ndw-mx-bars` `ndw-dns-barchart` `ndc-net-graph` `ndw-kit-chart` `ndc-weather-hours` `ndw-market-spark` `ndc-legend` `ndw-dns-ring-legend` |

## 7. Icons and pictures

| Element | Variants | Proposed models | Drawn by |
| --- | --- | --- | --- |
| Icons and logos | 21 | three sizes, one background | `nd-service-icon` `ndw-site-icon` `ndc-action-icon` `ndc-int-logo` `nd-icon-glyph` `ndc-map-node-icon` `ndc-mesh-icon` `ndc-source-logo` `nd-page-library-card-icon` `nd-page-settings-icon` `ndc-lib-icon` `ndw-family-icon` `nd-sheet-page-icon` `nd-mobile-order-icon` `ndw-game-icon` `ndw-pxy-letter` `ndw-upd-icon` `nd-category-emoji` `ndc-help-icon` `ndc-access-icon` `ndw-bookmark-folder-preview` |
| Covers and thumbnails | 14 | poster, square, landscape, full width | `ndw-media-poster` `ndw-mx-thumb` `ndw-music-cover` `ndw-read-cover` `ndw-req-poster` `ndw-photo` `ndw-rss-card-media` `ndw-rss-thumb` `ndw-mx-fan` `ndc-media-thumb` `ndw-media-hero` `ndw-mx-hero` `ndw-slide` `ndc-logo-preview` |

## 8. Blocks, dialogs and menus

| Element | Variants | Proposed models | Drawn by |
| --- | --- | --- | --- |
| Blocks and tiles | 22 | widget block, tile, clickable tile | `ndc-box` `nd-card` `nd-container-card` `nd-docker-stat-card` `ndw-mx-tile` `ndw-market-tile` `ndw-bookmark-tiles>*` `ndw-rss-card` `ndw-notif-bubble` `ndc-int-tile` `ndc-int-row` `ndc-help-card` `ndw-family` `nd-sidebar-card` `nd-service--bento` `ndc-media-item` `ndw-mx-shelf` `ndc-topology-welcome` `ndc-set-block` `ndw-api-explorer` `ndc-ssh` `ndc-restore` |
| Dialogs | 11 | dialog, large dialog, confirmation, phone sheet | `ndc-dialog` `nd-settings-modal` `nd-page-library` `nd-demo-dialog` `nd-tour-bubble` `ndw-card` `ndw-guide` `nd-sheet` `ndc-confirm` `ndw-viewer` `ndc-gallery` |
| Menus and bubbles | 8 | menu, bubble, results | `ndw-dns-menu` `nd-header-more-panel` `nd-custom-select-menu` `nd-service-tooltip` `ndc-info-bubble` `ndc-chart-tip` `ndc-market-results` `nd-page-editor-alert` |
| Toolbars | 10 | header, editor bar, dialog foot | `nd-header` `nd-page-editor-bar` `nd-dock` `nd-mhead` `nd-page-mobile-bar` `nd-page-dots` `ndc-dialog-foot` `nd-page-library-footer` `nd-docker-resource-selection` `ndc-media-bar` |

## 9. Messages

| Element | Variants | Proposed models | Drawn by |
| --- | --- | --- | --- |
| Messages | 27 | loading, empty, to set up, information, error | `ndw-skeleton` `ndw-spinner` `nd-spinner` `nd-spin` `ndc-empty` `ndc-welcome` `ndc-callout` `ndw-alert` `ndc-set-empty` `ndc-set-note` `ndc-int-empty` `ndw-mx-notice` `ndw-terminal-notice` `ndc-test` `ndc-check` `nd-docker-resource-empty` `nd-docker-resource-error` `ndw-help` `ndc-generate-note` `ndw-mx-empty` `ndw-media-poster-fallback` `nd-page-empty-slot` `nd-page-search-empty` `ndc-merge-note` `ndc-dialog-hint` `nd-widget-failure` `nd-page-widget-missing` |

## 10. Finishing

Spacing, corners, hover, keyboard focus and motion, once the parts are in place.

## One of a kind

Their drawing stays. Their text, colours, buttons and messages still follow the shared parts.

| Element | What is its own | Drawn by |
| --- | --- | --- |
| Clock | its four styles | `ndc-clock` |
| Weather | the animated sky and icons | `ndc-weather` |
| Quotes | six typefaces | `ndw-quote` |
| Calendar | the month grid | `ndc-calendar` |
| Network map | nodes and links | `ndc-map` |
| Terminal and logs | console background and colours | `ndw-terminal` `nd-terminal` |
| Playing now, large | picture behind, film or music | `ndw-mx-hero` `ndw-media-hero` `ndw-music-now` |
| Fan of covers | media and game shelves | `ndw-mx-fan` |
| Photos | mosaic, strip, slideshow, viewer | `ndw-photo-mosaic` `ndw-photo-strip` `ndw-slideshow` `ndw-viewer` |
| Timer | the walking character | `ndw-walker` |
| Repository activity | the grid of days | `ndw-repo-grid` |
| Uptime | one line per check | `ndw-uptime-beats` |
| Certificates | the strip of expiry dates | `ndw-cert-strip` |
| Markets ticker | the running text | `ndw-ticker` |
| Web page | a site inside a widget | `ndw-webpage` |
| API explorer | the tree of an answer | `ndw-api-tree` |
| Theme previews | the small mock-up | `ndc-theme-mini` |
| Colour picker | the palette | `ndc-color-grid` |
| Page editing | grid, drop preview, resize marks, magnet guides | `nd-page-grid--editing` `nd-page-resize` `nd-page-snap-guide` |
| Product tour | the spotlight | `nd-tour-spot` |

Looks special but is not: latency graph (chart), DNS and certificate rings (ring), numbers of the overview, Docker and countdown widgets (figures), notification bubbles (tile), notification timeline (rows), years of photos (bars).

## Per widget

What each widget must be checked for. `docker-summary` and `device-chart` are not in the demo: check them by hand.

| Widget | Parts |
| --- | --- |
| bookmarks | fields, blocks and tiles, list rows, icons and logos |
| calendar | icon buttons, blocks and tiles, list rows + one of a kind |
| clock | blocks and tiles + one of a kind |
| container-updates | text buttons, icon buttons, blocks and tiles, list rows, badges and counts, icons and logos, pagers |
| countdown | icon buttons, pick one of several, fields, blocks and tiles + one of a kind |
| customapi | blocks and tiles, list rows, tables, bars and rings, messages |
| device | pick one of several, blocks and tiles, list rows, states, bars and rings, charts |
| devices | blocks and tiles, list rows, states, bars and rings |
| dns | switches and boxes, blocks and tiles, states, bars and rings, charts, list rows, tabs and navigation |
| docker-container-list | icon buttons, fields, blocks and tiles, states |
| docker-explorer | icon buttons, tabs and navigation, switches and boxes, blocks and tiles, states, badges and counts + one of a kind |
| docker-hosts | drop-down lists, blocks and tiles, states |
| dockeractions | icon buttons, blocks and tiles, list rows, icons and logos, text buttons |
| dockercontainers | icon buttons, blocks and tiles, list rows, states |
| game-servers | text buttons, blocks and tiles, list rows, bars and rings, icons and logos |
| markets | pick one of several, blocks and tiles, badges and counts, charts, list rows, bars and rings, icon buttons + one of a kind |
| media-arr | text buttons, blocks and tiles, states, bars and rings, icons and logos, list rows |
| media-downloads | icon buttons, pick one of several, blocks and tiles, list rows, bars and rings, icons and logos |
| media-indexers | blocks and tiles, list rows, charts |
| media-library | blocks and tiles, covers and thumbnails + one of a kind |
| media-nowplaying | blocks and tiles, list rows, states, badges and counts, bars and rings, covers and thumbnails, text buttons |
| media-queue | icon buttons, blocks and tiles, list rows, states, bars and rings, covers and thumbnails |
| media-recent | icon buttons, blocks and tiles, states, badges and counts, covers and thumbnails, list rows |
| media-requests | text buttons, blocks and tiles, list rows, states, covers and thumbnails |
| media-upcoming | tabs and navigation, blocks and tiles, covers and thumbnails, list rows, badges and counts |
| metric-cpu | pick one of several, blocks and tiles, charts |
| metric-gpu | blocks and tiles, list rows, bars and rings |
| metric-load | blocks and tiles |
| metric-memory | blocks and tiles, bars and rings, list rows, pick one of several, charts |
| metric-network | pick one of several, blocks and tiles, charts |
| metric-temperature | blocks and tiles |
| music-library | blocks and tiles, bars and rings, covers and thumbnails |
| music-nowplaying | icon buttons, blocks and tiles, list rows, bars and rings, covers and thumbnails + one of a kind |
| music-playlists | icon buttons, blocks and tiles, list rows, covers and thumbnails |
| music-recent | icon buttons, tabs and navigation, blocks and tiles, covers and thumbnails, list rows |
| music-top | icon buttons, tabs and navigation, blocks and tiles, list rows, covers and thumbnails |
| network-tools | icon buttons, fields, blocks and tiles, list rows, badges and counts |
| network-topology | icon buttons, icons and logos + one of a kind |
| networkgraph | blocks and tiles, states, charts |
| notes | icon buttons, blocks and tiles |
| notifications | blocks and tiles, list rows, states |
| page-actions | text buttons |
| page-menu | tabs and navigation |
| page-search | fields |
| photos | blocks and tiles, covers and thumbnails, icon buttons + one of a kind |
| photos-stats | blocks and tiles, list rows, bars and rings |
| proxy-certificates | text buttons, blocks and tiles, list rows, bars and rings + one of a kind |
| proxy-domains | text buttons, icon buttons, blocks and tiles, list rows, states, icons and logos, pagers, badges and counts |
| quickstats | blocks and tiles |
| quotes | icon buttons, blocks and tiles + one of a kind |
| reading | blocks and tiles, list rows, bars and rings, covers and thumbnails |
| repositories | blocks and tiles, list rows + one of a kind |
| retro-library | blocks and tiles, list rows, bars and rings, covers and thumbnails + one of a kind |
| rss | tabs and navigation, blocks and tiles, list rows, icons and logos, covers and thumbnails |
| service-category | blocks and tiles, list rows, icons and logos |
| service-ports | check by hand |
| spacer | check by hand |
| speedtest | icon buttons, blocks and tiles, states, charts |
| storage | blocks and tiles, list rows, bars and rings |
| syncthing | blocks and tiles, list rows, states, bars and rings |
| tailscale | text buttons, blocks and tiles, list rows, states, badges and counts, icons and logos |
| terminal | icon buttons, switches and boxes, drop-down lists, blocks and tiles, states + one of a kind |
| todo | text buttons, icon buttons, switches and boxes, fields, blocks and tiles, list rows |
| ups | blocks and tiles, states, bars and rings |
| uptime | blocks and tiles, list rows, states + one of a kind |
| vpn | icon buttons, blocks and tiles, states |
| weather | blocks and tiles, charts + one of a kind |
| webpage | icon buttons, blocks and tiles + one of a kind |

Outside widgets: header and its menus, dock, editor bar, widget library, phone header, sheet and page order, every settings page, every dialog, icon and theme galleries, problem report, demo window and chip, sign-in, first-run guide, product tour, error pages.

## Found on the way

- Ad blocking widget: the pause menu goes under the next widget, whose text shows through it (part 8).
- Docker images and volumes use the browser's own boxes (part 3).
- The device dialog shows the raw name of the icon in a field (part 4).
- Classes no component uses, to remove with the part they belong to: `nd-action-menu`, `nd-brand`, `nd-brand-dot`, `nd-desktop-only`, `nd-dropdown`, `nd-dropdown-item`, `nd-header-actions`, `nd-header-tab-add`, `nd-host-btn`, `nd-host-selector`, `nd-mobile-edit-toolbar`, `nd-mobile-only`, `nd-page-narrow-note`, `nd-responsive-table`, `nd-docker-resource-control`, `nd-title-anim-spotlight-silver`, `ndc-chips`, `ndc-welcome-actions`, `ndc-icon-choices`, `ndw-bookmark-folder-icon`, `ndw-more`, `ndw-muted`, `ndw-textarea`, `ndw-timer-actions`, `ndw-timer-presets`, `ndw-up`.
