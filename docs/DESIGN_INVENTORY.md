# Design inventory

Every kind of element the interface draws, and the few that are one of a kind.
Where the harmonisation started from, and what stays one of a kind. The rules are
in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

Made on 2026-12-22 from the source and the running demo (pages, editing, widget
styles, dialogs, settings, phone, sign-in and first-run guide). "Variants" counts
the classes that draw the element today.

1. **Text**: done.
2. **Buttons**: done.
3. **Tabs, choices, switches and boxes**: done. Navigation (header menu, dock, settings list, page sheet and dots) keeps its own drawing.
4. **Everything else** (fields and settings, rows, states, badges, bars, charts, icons, covers, tiles, dialogs, messages): done.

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

What each widget must be checked for.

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

- `docker-summary` and `device-chart` are not in the demo: check them by hand.
- The network map, the terminal and the calendar grid keep their own drawing: only their text, colours and buttons follow.
