import type { Property } from './context';

/**
 * What an AI reads before it draws something, and only then: how a good page
 * is put together here. Kept out of the tools' descriptions, which are paid for
 * in every conversation.
 */
export const GUIDES = {
  pages: `A page answers one question ("is everything fine?", "what is there to watch tonight?"). Say it to yourself first, then keep 5 to 12 widgets that answer it.

THE GRID. 24 columns. You give rows, from top to bottom, and how wide each cell is; heights follow the content, so never work out positions. Widths of a row add up to 24.
- Good rows: 12+12, 8+8+8, 6+12+6, 16+8, 6+6+6+6. Rarely more than 4 cells.
- A cell may be a stack: small widgets one above the other beside a tall one. Aim for cells of a row that end at about the same height (list_widget_types with a type gives its usual one): a column far longer than its neighbours leaves a hole beside it.
- Narrow (4 to 6): clock, weather, one figure, a state. Medium (6 to 9): lists, a machine, a category of services. Wide (12 to 24): posters, charts, explorers, the network map.

WHAT GOES WHERE. What matters most is top left. Then what is looked at every day, then the details. Keep together what is about the same thing. Do not show the same figure twice: "quickstats" (the overview) already sums up services, machines, containers, storage.

SETS THAT WORK TOGETHER, on the same page:
- Docker: left, 6 wide, a stack of docker-hosts and docker-container-list; right, 18 wide, docker-explorer. Choosing a container on the left shows it on the right.
- Proxmox: proxmox, 8 wide (a tall one), beside a stack of proxmox-guests and proxmox-backups, 16 wide. To act on one machine: proxmox-guests, 8 wide, with proxmox-guest, 16 wide.
- Services: one service-category per category, several per row, all the same width.
- Media evening: media-nowplaying, media-recent (display hero or posters, 16 or 24 wide), media-upcoming, media-requests.

CARE.
- Only widgets that have something to show (list_widget_types marks the others). Nothing to fill a hole with.
- Leave the titles alone, except when two widgets of one type show different things.
- Same style for widgets of one family side by side (all "compact", or none).
- Do not touch a widget's own look (opacity, corners, accent) unless the person asked: the theme does it, and a page where every widget differs looks like a mistake. One accent at most, on the one that matters.
- The search, the page menu and the buttons stay at the top by themselves: do not list them.
- Build it in one go with design_page, then tell the person in two sentences what is on it. When their taste decides (calm or dense, which services), ask first with ask_person, with choices.`,
  themes: `create_theme works a whole theme out of one accent colour; use_theme puts it on.
- accent: what is active or chosen, links, charts. A colour that holds on the background: not too pale on a light theme, not too dark on a dark one. Softer is better than neon.
- tint (0 to 100): how much the surfaces take that colour. 10 to 25 stays neutral, 40 is clearly coloured, 70 and more is a statement.
- colors: only when the person wants a precise palette. background is behind everything, card is the ground of the widgets (close to the background, a little lighter), text is read on both. green, yellow, orange, red carry states: keep them recognisable. Text that could not be read is corrected.
- Name it with a word or two in the person's language, and show it before saying it is good: they see it on their dashboard.`,
  network_map: `The map answers "what runs where, and through what does it go?". Written with change_settings, part "network_map", and shown by the widget "network-topology".
- Look first: list_machines, list_services (its addresses say which machine carries what, when you may see them), list_containers, read_service "domains", "vpn_tunnel", "dns_blocking". Never guess a machine: ask with ask_person, or leave it out.
- kind "infra": the internet, the box, switches. "machine": each computer. "network": DNS, VPN, proxy. "service": the rest.
- Tie a node to its service or machine ("service", "machine"): it takes its name and its address, and follows them.
- One group per category of services, with the same name. Link a machine to the group rather than to each of its services: fewer lines, read at a glance.
- Links go from what carries to what is carried: internet → box → switch → machine → group. A label only when it says something: "2.5 Gb/s", "VLAN 20", "via the VPN".
- Under 60 nodes. When something changes later, send only what changes: the rest stays.`,
} as const;
export type GuideTopic = keyof typeof GUIDES;
export const TOPIC: Property = { type: 'string', description: 'What you are about to draw.', enum: Object.keys(GUIDES) };
