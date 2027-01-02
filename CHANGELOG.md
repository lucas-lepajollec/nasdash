# Changelog

Notable user-visible changes to NasDash will be recorded here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and published versions will follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- AI access (Settings → AI access): an assistant can look at the installation through NasDash and answer about it: what is wrong, services, machines and their history, Docker, Proxmox, network, media, downloads, alerts, pages. **Off by default, and a new access only looks.** Each assistant has a key of its own, and can be paused, given an end or removed.
- Connect any agent with one message (**Connect an agent**): Claude Code, Codex, OpenCode, Hermes or another, as long as it can read a page and run a command. It reads `/agent.md` on your NasDash, shows its code, and you choose what it may do when it appears. It uses NasDash through MCP or from its command line. Its key goes straight to a file of its computer, without being read by it. The list of accesses says about how many tokens each one adds to a conversation.
- An assistant can ask you something, on the dashboard and on your notification channels: one choice, several, a number, pictures, your own words, or a few questions in a row. An answer never permits an action by itself. It can wait for it without spending a token.
- Two widgets: **Assistant's note**, what your assistant writes for you (a few sentences, and what stands out), and **Requests**, what your assistants wait for, answered in place.
- An AI can also act, if you let it: start, restart, stop or update a container; start, restart, shut down, snapshot or back up a Proxmox machine; pause downloads; answer a media request; control a game server; build or rearrange a whole page in one go (you see what comes and what goes before you accept), place, set up, lock and hide widgets, make and change themes. Three ways to decide: **Simple** (only speaks; looks, which is recommended; acts with your agreement; acts alone), **By part**, or **Detailed**, one page per part with every single thing. Under the first two, what it comes to is written out: what it sees, does at once, asks for first, and can never do.
- An AI can arrange the whole of NasDash, part by part: the appearance (wallpaper and its colours, veil, opacity, blur, corners, font, icons, phones too), the order of the pages and the menu, every setting of every widget, the places of the weather, feeds, bookmarks, markets and quotes, services and categories (rename, move, reorder, remove), the names of the machines, the Docker buttons, what triggers an alert, the background tasks. It can also draw the **network map** from your services and machines, and keep it up to date. Each value is shown before you accept, every address in full.
- What needs your agreement shows on the dashboard, in the bell and on your notification channels, with Accept and Decline. The journal lists everything asked and done; whatever an AI changed in NasDash can be undone from there. An open dashboard follows what an AI changes.
- Whatever is chosen, an AI never touches accounts, passwords, keys, connections, the terminal, its own rights or where your notifications go, deletes no container, volume or backup, and never goes back to a snapshot. Removing a page, a service or a category is always asked. Addresses and domains, people and what they do, and logs stay hidden until allowed. Each access has a number of actions an hour and a list of what it must never touch.
- After an update, a card says what the new version brings (administrators, once), what is being worked on, and leads to the project. It can be read again from Settings → Help, which also leads to the project. Nothing is sent: it ships with the version.
- Settings → Media: choose whose colours the wallpapers that come with NasDash take. By default they follow the theme; with a theme you made, the closest shipped one is found from its colours, while you edit it too.
- A [forum](https://github.com/lucas-lepajollec/nasdash/discussions) for questions, ideas and dashboards to show, linked from Settings → Help. Issues are for problems.
- The guided tour shows AI access.

### Changed

- Light themes, redone. The four scenes of NasDash have real daytime versions (pond, valley, footbridge, grotto, and their portraits for phones), in the colours of each light theme, instead of a pale print of the night ones. Cards are lighter than what is behind them in every light theme, secondary text is darker, and the colours of states and links can be read: some were close to invisible on white. Titles written straight on a light wallpaper take the full text colour.
- The window that chooses an icon is redone: families in order, icons found by name in your language (every Lucide icon, not only those shown), the style of the icons beside the search. What a page or a category was given keeps its meaning when the style changes: many emojis used to turn into an unrelated icon.
- The lock of a widget is beside its title, with the eye and the arrow, instead of a badge on the corner of the card: it shows in colour while the widget is locked, and a press lets it go. The lock among the controls is only there to lock.

### Fixed

- Glances 5: disks, graphics card, temperatures, network and uptime are back. Only the processor and the memory were read, because this version arranges its answers differently.
- A drop-down list is as wide as its longest choice: names no longer wrap on two lines in a narrow one.
- With animations turned off on the device (reduced motion), the buttons of the header could run off the right edge of the page.

## [0.5.2] - 2027-01-01

### Upgrading from 0.5.1

- Pull and recreate NasDash with the same data mount; nothing else to do. Recommended to everyone: it protects the settings.
- If NasDash once started over with default settings after a power cut or a forced stop, look in its data directory for a file whose name ends in `.rollback`: it is the version from before. NasDash now names it in its logs when it starts. Stop NasDash, rename it to `config.json` (or `services.json`…), start again.

### Added

- Lock a widget in place (edit mode → the lock among its controls): it can no longer be moved or resized, and moving or resizing the others never pushes it: they stop before it or go past it. A small lock on its corner tells it apart while editing. A widget above it that grows with its content still makes it move down, so that nothing overlaps.

### Changed

- Only what you use is in sight, with nothing to choose. **Settings → Integrations** opens on what is connected; everything NasDash can connect to is in its catalogue, on a second tab, with a mark on what you already have. The widget library offers the widgets that have something to show here; the others wait under **Discover**, by what to connect, one press away from its form. The alerts of the notification settings, the figures of the overview and the list of widgets in the settings follow the same rule. Connect something, and its widgets, alerts and figures show up by themselves; a search still finds everything. Nothing already on a page changes.

### Fixed

- A process killed at the very moment it saved (a power cut, a forced stop, no memory left) could leave `config.json`, `services.json`, `topology.json` or `calendar.json` without its name, and the next start replaced it with the default one, although the old file was intact beside it. The new file now takes the place of the old one in a single step, so one of the two is always there; a start that finds a file missing after such a save brings it back.

## [0.5.1] - 2026-12-30

### Upgrading from 0.5.0

- Pull and recreate NasDash with the same data mount; pages, widgets and settings are kept as they are. Make a backup before upgrading: it is what a return to `0.5.0` starts from.
- The notifications are on after the upgrade, in the dashboard only: nothing is sent anywhere until you add a destination. To know when a service stops, the server asks each service's address once a minute even with no dashboard open; turn the rule (or the whole feature) off in Settings → Notifications.
- Uploaded wallpapers move from `data/logos/` to `data/wallpapers/` on the first start, and the settings that name them are updated; nothing to do. An older address (in a widget or custom CSS) still works. An older version does not look in the new folder: to roll back, restore the backup made before the upgrade.

### Added

- Your own themes (Settings → Appearance → My themes): start from another theme, from one colour or from your wallpaper, then change any colour. The editor is a panel beside the page: the dashboard itself, wallpaper included, wears the theme while you make it, and you can look at another page meanwhile; a text that cannot be read on its background is reported and mended in one press. Themes are exported and imported as files, can be chosen for phones, and dress the sign-in screen.
- A widget's own appearance (edit mode → Appearance): choose one or several widgets on the page and give them their own opacity, blur, corners, soft edges, outline and accent. What you do not set keeps following the general appearance; the widgets that differ have a dashed frame, are listed in the panel, and go back to the general appearance in one press, one by one or all at once.
- Notifications. NasDash's server now watches the installation by itself, whether or not a dashboard is open, and tells administrators when something goes wrong and when it is over: a machine, a service or a Docker engine that no longer answers, a disk nearly full, a machine too hot, a container that stopped or is unhealthy, a power cut, a certificate about to expire, a Proxmox or NasDash backup that failed. A bell in the header (in the menu on phones) keeps the list, a card shows what just happened. **Settings → Notifications** chooses what is watched, past what and for how long, how serious it is, and where it is also sent: ntfy, Gotify, Discord, Telegram or any webhook, each from its own level, with quiet hours. One thing can be silenced from the list. Several problems at once make a single message.
- More to be told about: a Proxmox server that no longer answers, a virtual machine or container that stopped (not when NasDash was asked to stop it, nor while a backup holds it), a Proxmox storage nearly full, a failing disk; the VPN tunnel; DNS blocking left off; an error reported by Sonarr, Radarr, Lidarr or Prowlarr; downloads in error; a Syncthing folder that no longer syncs; a UPS battery to replace. Off until you turn them on: Proxmox updates, Uptime Kuma monitors, indexers, media requests to approve, game servers.
- The overview also lists the open problems of the notifications (administrators), and can show Proxmox machines, Uptime Kuma monitors, the UPS battery, requests waiting and the share of DNS requests blocked, each read through its widget.
- Four Proxmox VE widgets, on the monitoring connection your machines already use (an API token with the `PVEAuditor` role), linked on a page as the Docker ones are. **Proxmox servers**: choose which Proxmox the page shows when you have several connections; how much runs on it, its nodes (press one for its version, waiting updates, physical disks with health and wear, and logs), storages and latest tasks. **Proxmox machines**: every virtual machine and container, listed as Docker's containers are; administrators start, restart, shut down or force a stop; the widget follows the task and says why it failed. **Proxmox machine detail**: the machine picked in the list, as the Docker explorer shows a container: its load now, address, disk, snapshots (take one before a change, go back to it) and live logs. Without it on the page, the list opens a window. **Proxmox backups**, for those who back up with Proxmox: which machines are backed up, which are late, never were, or failed their check, and the next run; press one for its backups, or to back it up now. A widget may also keep a connection of its own.
- What NasDash may do on Proxmox is chosen on each connection, and is only to look until an administrator says otherwise: start and shut down, back up too, or everything, going back to a snapshot included. The server refuses the rest even if the token would allow it. A machine can be protected (the shield in its detail): NasDash then never shuts it down, restarts it or takes it back. Going back to a snapshot asks for the machine's name. NasDash never deletes a backup, and a backup asked from it never prunes older ones. Every action is written in NasDash's own logs with who asked.
- One access for a whole Proxmox server, for administrators (Settings → Integrations → the connection, or the detail of a machine). **Logs only**, the default: a small readable script installed on the server is the only thing NasDash's key can start there, so the server itself refuses everything else; the logs of the server, of its containers and of its virtual machines (through the QEMU guest agent) are then followed live. **Logs and terminal**: its running containers also join the Terminal widget. A machine may still have an access of its own, which a virtual machine needs for a terminal.
- Portainer and Dockhand: give the address and a key, NasDash finds every Docker host the server manages and adds the ones you keep, each under its name. Their ID is no longer looked up by hand (it is still asked when the key may not list the hosts). Opening the window again shows those added since.
- The Docker hosts widget can list every host at once, each with its state and how many of its containers run (press one to show it on the page), and show the processor and memory its containers use together, and how many images and volumes it keeps.
- Several private networks: Tailscale and Headscale connections are no longer one of each, and each mesh widget chooses its own (the one saved last otherwise, as before).
- What's Up Docker following several Docker hosts: each update says which one it is on, and the widget chooses the hosts it lists. The game servers widget chooses the servers of a Crafty panel it shows.
- Terminal: a command that would stop NasDash itself (updating it from its own terminal) is held back before it runs. It would close the terminal and be cut off halfway, leaving NasDash stopped; NasDash offers to prepare the line so that it goes on by itself to the end. Recognised when the command, the folder shown or the terminal's title names NasDash.
- The Docker explorer and the detail of a Proxmox machine choose what they show in their settings: the tabs of the explorer, load, ports, volumes, information, snapshots, action buttons, and the logs (shown or not, their height, background, text size and line wrapping). Hidden logs are not read either. Both draw their logs the same way.
- Sort and filter Docker's containers and Proxmox's machines from the button beside their search: by CPU or memory used (the figure then shows on each line), name, state, uptime; only what runs or is stopped, one Compose stack, one kind, tag or server. An administrator can keep the choice as the widget's default, also in its settings. A list sorted by load holds still while the pointer is on it.
- Settings for the Buttons widget (edit mode → pencil): three styles (separate, grouped, or everything in the account's menu), and what shows (the hide information button, the notifications, the account name). They apply to every page, or to one only.
- Settings → Media: every unused logo can be deleted at once, after a confirmation.

### Changed

- Signing in and the first-start guide look like the rest of NasDash: the dialogs' window under the time for the first, the settings' window for the second. The guide speaks the browser's language from the first screen and keeps it, and its integrations step is the page of the settings itself: everything NasDash connects to is there, with its search and its tests.
- The guided tour is new. It opens the real screens one after the other (edit mode, the library, integrations, appearance, notifications, access, backups…) and explains them in a card that stays in the same place, on phones too. Nothing it opens is changed. Settings → Help shows it again.
- **Hide information** (the eye) hides all of it: places (weather, VPN), public address, domains and certificates, DNS clients and requests, people (who is watching, requesting or playing, the account's name), the network map's ports, terminals, and the addresses inside notifications. It used to leave many of these in sight. It stays on after a reload.
- Outlines and corners (Settings → Appearance) also dress what opens over the page: dialogs, settings, panels, menus, toasts. Signing in and the first-start guide wear everything Appearance decides, accent, outlines and fonts included.
- The demo lets you sign out and in again (demo / demo, or as a viewer), manage fictional accounts and play the first start.
- The Proxmox widgets have their own family in the widget library.
- Logos and wallpapers are two separate libraries, in the settings and on disk. Large pictures imported before wallpapers were told apart, which nothing uses, join the wallpapers.
- The wallpaper gallery opens on small versions of the pictures, and an uploaded picture is no longer downloaded again at every visit: the browser keeps it and asks whether it changed (signed out, it gets nothing).
- A bookmarks folder that holds only folders shows them, as it shows sites; a single one is centred.
- The access list of a user names every widget a permission opens, Docker and network map included.
- The edit bar is clearer: what adds and dresses, undo and the magnet, then Cancel and Save. The magnet is a button like the others, and Cancel shows once there is something to cancel.
- Settings: room between a field, a list and what follows them; the edit mode note is quieter.
- Settings → Widgets starts with the ten kinds of widgets that have general options (services, machines, network map, feeds, markets, quotes, bookmarks, clock, calendar, weather); the others are listed below, with nothing to open. The pages that only listed connections are gone (they are in **Integrations**), and an option that concerns one widget is now in its own settings: the style of a clock and of the weather, the action buttons of a container list, the details of the latency graph. What you had chosen for all of them still applies until you change it in a widget.
- The Docker hosts widget has a single pencil in edit mode, like the others: the order of the hosts and the counters. Hosts are added, edited and removed in **Settings → Integrations**, where they can now be edited too.
- Phones: a swipe slides both pages together under the finger, the next one already drawn; a quick flick is enough, and a finger that comes back cancels. Each page keeps its scroll position, and the page dots turn the page the same way.

### Fixed

- The access to a Proxmox server is tried before it is saved, and NasDash checks that the server gives exactly what was chosen (the logs alone, or the terminal too): what does not match is said in the window. A successful test says that the access still has to be saved. The logs connect again by themselves after a change, or when you come back to the page.
- Logs that cannot be read say why in their place, instead of a message drawn over the widget. A container whose system journal does not run shows `/var/log/syslog` when it has one. When it keeps no logs at all, the widget says so and names the usual cause on Proxmox, the container's Nesting option.
- Longer languages and the monospaced font: choices that ran out of the theme editor, labels under figures and entries of the settings that were cut now take a second line. A few messages of Settings → Users and access were only in French.
- Choices that jumped back for a moment: several changes made quickly in the notification settings, and any setting changed while the dashboard was reading them again. Changing the period of a machine's chart, or the tab of the Docker explorer, no longer takes the widget apart and back.
- A category taken off its page kept its services in the overview, the ports and the notifications, with nowhere to find it. They are no longer counted nor watched; Settings → Widgets → Services lists these categories, to delete the ones no longer needed.
- A service behind a bot check that redirects to itself (some public sites) was shown as not answering.
- Container updates: **Update all** no longer updates the rebuilt images the widget was set to leave out.
- The mesh widget keeps its settings button when its network does not answer, and no longer links to Tailscale's console for Headscale.
- Safari: the buttons of the header could flicker without end after being moved, until the page was reloaded.
- Phones: the widgets lost their blur while a page was being swiped, and a dark band could show at the bottom of the screen.
- Coming back to a page with covers, charts or tiles drew it for an instant at the wrong width before it settled; the first settings page did the same with its themes.
- The account name in the page buttons was cut on narrower windows instead of getting the room it needs.
- The demo refused to save the terminal access of a machine.
- A logo used by a page, a widget or a bookmark was listed as unused in Settings → Media.

## [0.5.0] - 2026-12-23

### Upgrading from 0.4.5

- Pull and recreate NasDash with the same data mount; pages, widgets and settings are kept as they are. Roll back by recreating the recorded `0.4.5` image with the backup made before the upgrade.
- The number of backups kept now counts backups made by hand too, and is 3 unless you chose another number: the next backup (by hand or automatic) removes the oldest ones past it. Download any backup you want to keep before upgrading.

### Added

- Terminal widget (administrators only): a shell on your machines over SSH, with a list to switch between them. Each machine keeps its shell while another is shown and after a page reload; a session ends with its shell, with its button, or after 15 minutes with nobody watching it. Terminal access is turned on in a machine's settings (address, port, user): NasDash signs in with its own Ed25519 key, created on first use and stored encrypted in the data directory (backups carry it), and shows the command that adds it to the account's `authorized_keys`; no password is stored or tried. The machine's fingerprint is trusted on the first connection (or by the dialog's test) and a different one is refused until it is forgotten in the machine's settings. Viewers never receive a machine's SSH address or account. The public demo's terminal is simulated in the browser and reaches no machine. A dot after each machine's name in the list shows the state of its session; its height is set with a slider, and an auto-scroll switch keeps the newest lines in view (scrolling up stops it).
- Problem reports (administrators): `Ctrl + Alt + B`, or Settings → Help, prepares a file about a bug that comes and goes: the last three minutes of technical events (errors, failed or slow requests, layout shifts, clicks on which kind of element), the elements under the pointer, the ones the browser draws on their own surface, the browser and its graphics card, with a note and a screenshot if you add them. It is saved on your computer and sent nowhere; it holds no text from the page, and addresses are removed from error messages.
- Terminals (the Terminal widget, a container's logs in the Docker explorer) have a background setting: the theme's surface (default) or a darker well.
- Docker actions have three styles (list, buttons, icons) in the widget's settings, and their icon is chosen in the icon window like everywhere else.
- The icon window can import a logo (bookmark links and Docker actions).
- A magnet in edit mode: a widget dropped within 16 px of a side neighbour's edge lines up with it (tops first, then bottoms) or closes up under the widget above, with a thin line while dragging. A "Magnet" switch in the editing bar turns it off (remembered by the browser; not shown on phones and tablets, which reorder in a list).

### Changed

- Every text of the interface follows one shared set of roles (`docs/DESIGN_SYSTEM.md`): the same kind of text now has the same font, size, weight, spacing and colour in every widget, dialog, setting, guide and on phones. One font for code and addresses, and fewer different inner corners.
- The clock fits narrow widgets.
- Every button comes from one set: the same action has the same look, size and place in widgets, dialogs, settings, the guide and on phones. A button that is working shows a spinner and cannot be pressed twice; one that cannot be used yet is dimmed; what is written on it is readable in every theme.
- Appearance has an "Accent presence": discreet (main buttons, switches, links, charts), balanced (also what is chosen in the settings and windows, by default) or strong (also in widgets, play buttons and the field you type in). The arrow keys move inside a group. On phones a long row of choices takes a second line instead of being cut, and a wallpaper of yours can be deleted by touch.
- Widgets share the same parts: a number always sits over what it is, a state is one dot before the name, bars, chart keys, tiles, covers and tags look the same, and lists are apart by space instead of lines. Notifications show a dot instead of a coloured edge.
- Dialogs put each setting on one line, its name on the left and what sets it on the right, without lines or full-width bars: they are shorter and read faster.
- One Containers widget replaces "Container list" and "Docker containers": a standard and a compact style, a number of rows, automatic scrolling, an optional search field, and its own host when the page has no Docker hosts widget. The ones already on your pages stay where they are, with their settings. The images and volumes sit on a surface with their title and search.
- Docker actions show whether their containers run and are quiet tiles: a switch for the ones that toggle, a start or stop button for the others, which rests when there is nothing left to do. The buttons and icons displays follow, without blocks of accent colour.
- Docker explorer: **Prune** removes every unused image or volume at once, after a window that lists them and the space it frees.
- The window that adds widgets has its families on the left, cards of one size with a line icon for every widget, a search through all of them, and what you picked at the bottom, to remove one by one.
- A widget with something missing keeps its shape: one quiet line where its content would be, a small button at the end of it when there is something to connect, the outline of what comes while it loads for the first time.
- When a service stops answering, its widget keeps the last data, without colour, with a red dot and since when. The same for a machine that is off: its gauges stay at their last values, greyed (after a restart of NasDash too), and its dot turns red.
- RomM: a platform whose newest games have no cover looks at more of them, then at screenshots; one without any picture shows its logo instead of a black card. These pictures are read once an hour rather than every two minutes.
- Bookmarks and feeds find many more site icons: written in the page itself, mislabelled by the server, up to 1 MB, at the link's own address when several applications share a name, and, for an application behind a sign-in page, its logo found by the link's title or address.
- Overview widget: the whole dashboard at a glance. Its main figure says whether all is well (or shows services, machines, containers or free space), what needs attention is listed under it, then the figures you choose, in your order, on a line, in tiles or as a list: services that answer, machines on, containers running, free space, updates, downloads, the hottest processor, latency, the next event…
- Ports widget: each port with the services behind it, and settings: labels, a list or a tape that passes on one line, with or without the names, by number or by service, a number per page.
- In a wide widget the figures stay together on the left instead of spreading over its whole width; the retro library says its size like its other figures.
- Settings → Tasks and backups: each task's state on one line, its rhythms one under the other on the right.
- "Recently played" (Jellyfin, Emby, Plex) is now "Recently watched".
- The terminal scrolls with fingers, with momentum.
- Network ports widget: its settings, in edit mode, show or hide the availability checker and the free port generator.
- Containers and ports lists: rows are as wide as the search field above them, and a fade replaces the scrollbar that covered them.
- One search field and one field look in the whole interface, light themes included.
- Red is kept for what takes something away: starting a server, updating containers or approving a request are confirmed with the main colour.
- The icon of a machine is chosen in the icon window, like those of pages and categories.
- Secondary text is easier to read in every theme, in the theme's own tones.
- Widget and category titles take the same height, so blocks side by side start on the same line; the Fleet widget's rows start at the same distance from the edge as other widgets.
- The Docker hosts widget picks its host from a list, in edit mode too, where the one shown can be moved, edited or removed. The terminal's machine and the download client are chosen the same way. A container's logs show an auto-scroll switch instead of a checkbox, in the monospace font of the terminal.
- Lists no longer light up their border when clicked; the keyboard still shows where focus is. Every switch has the same size (the edit bar's magnet was smaller).
- Settings → Users and access: what a viewer may see is ticked in two lists instead of bubbles. Pages are the dashboard's real pages, in menu order with their icons; widgets are grouped by kind, searchable, with a count, and shared permissions say which widgets they open. Everything ticked is saved as no restriction, so pages and widgets added later are open too.
- Each widget chooses where its title sits: an arrow beside the title's eye in edit mode puts it inside the widget's block or back above it (categories included). Inside, the edit controls show in the block on the title's line, and a hidden title shows there on hover with the block reaching up behind it. The two appearance settings for titles (widget titles, category titles and their position) are gone; widgets without their own choice keep what those settings said.
- Bookmark folders show the icons of the first four sites they hold, in every display, instead of a folder symbol or their own icon.
- Settings → Tasks and backups uses plain setting rows like the rest of the settings: no icon per task or backup, a status word only when a task needs attention (red for a problem), rhythms placed under the task when the line is too short. The number of backups kept (1 to 10, 3 recommended) is always shown, and the list shows the last 3 with "Show all".
- Creating a page from Settings → Pages takes a name and an icon only, then opens the page in edit mode on the widget library. The layout choices are gone (the API still accepts them).
- The Docker action window uses the dashboard's search field and puts the icon beside the name.
- The page shown in the phone page sheet is solid accent.
- The clear button of the wallpaper addresses (computer and phone) sits inside the field, and the settings search text is centred in its field.
- Edit mode no longer moves the page: a hidden title takes no room. While its widget is hovered, the widget (and the widgets it would then overlap) slides down by a title row for display only, and the title shows there dimmed with its crossed eye, the controls on its line, as for a shown title; it slides back when the pointer leaves and never moves during a drag or a resize. The grid itself is the same in both modes. In desktop edit mode a widget's width is changed from its sides and bottom corners only, below its title and controls. When the title and the controls do not fit on one line, the controls show on a row of their own above the title while the widget is hovered (the widget slides by that row too).

### Fixed

- Settings → Tasks counts every address pinged: with more than 50, it only counted the last ones ("1/1").
- A long scroll inside a widget (a terminal, logs, a list) no longer carries the whole page away once it reaches the end; the page scrolls again after a short pause.
- Posters and backdrops reach the right edge of their card: a dark strip was left there.
- Leaving edit mode with an automatically scrolling list no longer sends the widgets under it far down the page.
- Containers widget with automatic scrolling: after edit mode, or a visit to another page, it could show every container at once, without scrolling, until the page was reloaded.
- With a background blur, a widget no longer shows a straight cut, lighter on one side, when the pointer goes from one widget to another.
- The pause menu of the ad blocking widget no longer goes under the next widget.
- Docker images and volumes use NasDash's own boxes, filled in light themes too, and their headings are translated in every language.
- The timer's durations are readable in light themes.
- The accent colours in Appearance are back to their full size.
- Custom API: text and dates shown as gauges no longer spill out of their ring.
- On phones, the machines of the Fleet widget show their whole name above their measures.
- A widget that fails no longer takes the whole dashboard down: it shows a short message with "Try again" and the others stay. If the dashboard itself fails, a page in the interface language says so and offers to reload.
- A damaged `services.json`, `topology.json` or `calendar.json` is copied next to the original (`<name>.corrupt-<date>`) before an empty one takes its place; it used to be erased by the next saved setting. A file that can be neither read nor copied is never written over. Saved files are flushed to the disk before they replace the previous ones, so a power cut does not leave a half-written file.
- Saved passwords, keys and tokens survive a changed encryption key (`NASDASH_JWT_SECRET`, `encryption.key`): they were erased by the next saved setting; they are now kept encrypted and read again once the previous key is back. The log says how many are concerned.
- Saving a setting no longer freezes the server for longer with each saved connection (about 1.8 s with 30 of them on the test machine): the encryption key is derived once instead of once per secret.
- Errors in the server log show their message, their cause and where they come from instead of `{}`; credentials and query values in addresses are left out.
- The Docker image is smaller: it no longer carries the project's sources, documentation and tests, nor an image library it does not use.
- While a widget is moved or resized, the controls shown on hover stay hidden, on that widget and on the ones the pointer passes over.
- Entering edit mode answers the click at once: the button and the edit bar show first, and the widgets are drawn again for edit mode in the background.
- Changing a widget's width is smoother: the widgets pushed around are no longer moved inside the page at every step (which made the browser lay the whole grid out again), only once when the handle is released, and starting or ending the change no longer restyles every element of the page.
- Starting a width change or a drag in edit mode no longer scrolls the page back to the top: a button left focused (often "Edit mode") made the browser scroll to it.
- A hidden title shown on hover keeps its name on one line: category titles kept room for the controls inside the title row, which left no room for the name, and the eye and arrow could wrap.
- Jellyfin widgets no longer fail with an authentication error when Jellyfin's legacy authorization is turned off: the key is sent in the standard `Authorization: MediaBrowser Token="…"` header, with `X-Emby-Token` kept for Emby and older servers (#203).
- Showing or hiding a title with its eye while the widget is hovered in edit mode swaps the hover slide for the real place in one frame, without a bounce.
- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.
- Renaming a page in edit mode: a double click on a page other than the one shown now opens its name instead of only showing the page, and the name field of a page just created or switched to gets the keyboard focus. The pencil and bin above a page no longer catch clicks while hidden, so a neighbour's bin cannot take the pencil's click.

## [0.4.5] - 2026-12-12

### Upgrading from 0.4.4

- Pull and recreate NasDash with the same data mount; nothing to migrate. Existing installations keep their interface font (Geist Mono); Outfit can be chosen in Appearance → Font. Roll back by recreating the recorded `0.4.4` image.

### Changed

- Smoother page editing: dragging a widget no longer redraws every other widget on each pointer move, the landing slot is drawn once per frame, and the dragged widget moves on its own layer. Resizing no longer forces a style recalculation on every step.
- The calendar and the clock create their date formats once instead of on every render (the clock ticks every second), and the page buttons are measured only when their content changes.
- New installations and the public demo use Outfit, the site's font, as the interface font. Existing installations keep Geist Mono; Appearance → Font now offers both.
- The public demo's welcome is a plain sheet with five ambiance examples (theme, wallpaper and corners together), as on the site.

## [0.4.4] - 2026-12-11

### Upgrading from 0.4.3

- Pull and recreate NasDash with the same data mount; nothing to migrate. The number of containers or articles chosen before in the Container updates and News feeds widgets becomes their page size. Roll back by recreating the recorded `0.4.3` image.

### Added

- Reverse proxy integrations: Caddy (admin API), Nginx Proxy Manager and Traefik (API), read only. NasDash opens each name once to check that it answers and to read its certificate.
- Domains widget: the proxy's names, where they lead and whether they answer, as a list, grouped by machine (named after the dashboard's machines) or compact, with the category service's logo. An administrator lists new names (from a category service or any address); the widget shows the configuration to paste into the proxy (Caddyfile blocks, Traefik dynamic configuration, or the values for Nginx Proxy Manager) and each name leaves the waiting list once the proxy serves it. NasDash never writes the proxy's configuration.
- Certificates widget: who signed each name's certificate and the time left, as a list, a summary ring or a tile.
- Services have an optional proxy address. The service form offers the name a connected proxy serves for the local address, and "Open through the proxy first" opens the card through it, falling back to the local address with a warning while it does not answer.
- An address served by a connected proxy shows its name in the ping details ("OK · Caddy") instead of "self-signed certificate".
- The settings search finds single options (a row, a field or a heading with its hint and choices), opens their section and marks them, instead of matching section names only.

### Changed

- Long lists in the Domains (list display), Tailscale and News feeds (list, headlines and magazine) widgets are shown page by page ("‹ 1 / 3 ›"), or scroll by themselves in a slow loop that stops under the pointer, as on the Docker containers widget; Container updates is shown page by page. Each widget's settings choose the items per page (or show all) and, where offered, automatic scrolling, instead of a number of rows with "show more". A number of rows chosen before stays the page size. Tailscale gets a settings button for it.
- Rows of the Domains, Certificates, Container updates and Tailscale widgets hover like the Docker containers' (rounded, with room around them, inside the block).
- A service's hover bubble is kept for its secondary address (another address or a linked service); its proxy address no longer gets one.
- On touch screens, a long press on a service opens its secondary-address bubble (a tap elsewhere closes it); a normal tap still opens the service.
- The service forms show the proxy address and "Open through the proxy first" only once a reverse proxy is connected in Integrations, or for a service that already has a proxy address.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- macOS: rows of the widget library (Add a widget) and of other dialogs that scroll an inner area could vanish and come back while scrolling. Those areas get their own layer like the settings, the library's cards no longer lift on hover, and the page behind the library is no longer re-blurred.

## [0.4.3] - 2026-12-09

### Upgrading from 0.4.2

- Pull and recreate NasDash with the same data mount; nothing to migrate. A dashboard that used one of the earlier bundled wallpapers now shows the pond scene. Roll back by recreating the recorded `0.4.2` image.

### Changed

- Demo: the retro library and the game servers show real pictures (covers of made-up games and server icons drawn for NasDash) instead of placeholder landscapes.
- New wallpapers: four pixel-art scenes (pond, valley, footbridge, grotto) that take the colours of every theme, pale in the light themes so text stays readable. The pond is the default; the earlier wallpapers are retired and a dashboard that used one now shows the pond.
- Status marks follow one pattern: a small flat dot in the same place on every row, on the name's line (machines, containers, Docker hosts, Tailscale devices, uptime, latency, integration states), green when it runs and red when it is stopped or down, instead of ticks, glows, pulses and coloured borders.
- The current page in the page menu (pill, segmented and icons styles, and the group menus) is a solid accent fill with contrasting text.
- The device widget no longer shows the machine's icon beside its name.
- The upcoming releases tab for running series is called "Airing" in English.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- The wallpaper is shown at its real framing instead of 20 % enlarged, and on phones it reaches the bottom of the screen when the browser's toolbar slides away.
- Retro library: the shelves slider goes up to every platform, not only those whose newest games have covers; covers are looked for among each platform's last twelve games instead of three, and a platform without any shows its name and count.
- Network map group names and the port list sources are translated (the demo's groups showed in French).
### Security

- `minimatch` is pinned to 11.0.12 in the development tools, closing a regular-expression denial-of-service advisory.

## [0.4.2] - 2026-12-01

### Upgrading from 0.4.1

- Pull and recreate NasDash with the same data mount; nothing to migrate. Roll back by recreating the recorded `0.4.1` image.

### Added

- **Game servers** widget, laid out like the devices fleet: each server with its own icon, its version, how long it has run and its world size, its message of the day, its players, CPU and memory as bars in the theme's accent, and who is playing; a stopped server is dimmed, and how many are online sits beside the title. From Crafty Controller (API key; for administrators, start, stop and restart beside the server on hover, the last two after a confirmation) or a Minecraft Java server asked directly like the game does (no account; its icon, version, message, players and latency, the SRV record followed when no port is given; a server that does not answer is shown offline).
- **Retro library** widget: RomM (client API token or account), laid out like the media library: games, platforms and saves as figures, the biggest platforms as shelves of their latest covers (the others as text), and the games added last as covers or a list, like the reading widget.
- **Repositories** widget: Forgejo, Gitea, GitHub (or GitHub Enterprise) and GitLab (or a self-managed one) with an access token: the account's activity as a grid of days in the theme's accent (up to a year, as wide as the widget), what waits for you (reviews asked, issues assigned, unread notifications or GitLab to-dos), then your repositories by latest activity with their latest commit, CI state when it is running or failing, open pull requests and issues, and latest release. Show the activity, the repositories or both; forks, mirrors and commits can be hidden.
- Public demo: a Crafty Controller with two fictional servers, a RomM library of free games and homebrew, and a forge with fictional repositories.

### Changed

- Retro library: on a wide widget the cover shelves share the whole width and the other platforms spread over up to six columns; covers are read for the 24 biggest platforms, and the settings say which platforms have none.
- Game servers: on a wide widget, each server takes one line (name and details, measures, controls); a server without an icon of its own shows no placeholder letter. Repositories: the activity grid spans the whole width of a wide widget.
- Retro library: choose how many platforms get a shelf of covers (up to every platform that has covers), and which platforms are shown and in what order. Shelves fill their lines evenly instead of dropping to two.
- **Wallpaper that follows the theme**, now the first of the shipped wallpapers and the default of new installations: the same soft folds, re-tinted for each of the 26 themes (a portrait picture on phones; NasDash's own theme takes the light picture in light mode). Wallpapers already chosen stay as they are.
- **No more tinted pills**: update levels, request states, market changes, integration states, connection test results, Docker resource use and setup alerts are plain words; only what needs attention takes the theme's red. Approve, decline, update and game server controls are one neutral tile, visible at rest, and Docker's start, update and stop buttons are no longer tinted.
- **Search on the Integrations and Widgets settings pages**, the dashboard's own search field held at the top of the page: integrations by service, connection or category, widgets by name, purpose, group or page.
- The public demo uses the new wallpaper and a calmer arrangement of its Home, Services and Machines pages.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Crafty Controller: memory sent in bytes showed as terabytes, and a version or message Crafty could not read showed as “False”.
- The GitHub connection accepts github.com or a profile link in its address field, and reaches an Enterprise server from its web address.
- Crafty Controller says why a key sees no server: without Full Access, a key only sees the servers its user gets through a role, even for a super user.
- On light themes, the settings window, dialogs and menus followed the card opacity of Appearance and let the dashboard show through; they stay opaque again.
- Home Screen app on iPhone: no more blur over the top of the screen. The deprecated
  `black-translucent` status bar style made iOS 26 and later blur the top of installed apps;
  NasDash now uses the default style, an opaque status bar in the theme colour with the app
  right below it. Remove NasDash from the Home Screen and add it again: iOS only reads this
  setting when the app is added.

## [0.4.1] - 2026-11-23

### Upgrading from 0.4.0

- Pull and recreate NasDash with the same data mount; nothing to migrate. Roll back by recreating the recorded `0.4.0` image.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Adding NasDash to a home screen or dock shows the NasDash logo with every browser: besides the manifest icons and the linked Apple icon, the conventional `/apple-touch-icon.png`, `/apple-touch-icon-precomposed.png` and `/favicon.ico` now exist (they answered 404). A web app added before 0.4.0 keeps its old picture until it is removed and added again.
- Testing a qBittorrent connection in the settings always failed with "invalid request" while the widget worked: the test required the fields of both sign-in modes (user and password, and an API key); it now requires only those of the chosen mode.
- Service categories in the bento and logo layouts: tiles had grown too large in narrow widgets (a 250 px widget held two bento tiles or medium logos per line). The smallest tile is smaller, so such a widget holds four small logos, three medium logos or bento tiles, and two large logos; a short line keeps its size.
- Phones and tablets: service categories in the logo layouts (small, medium, large) span the whole line again (square tiles as wide as their column, about 5, 4 and 3 to a phone's line); the Widgets / Order switch in edit mode follows Appearance (surface, blur, outlines, soft edges, corners) and the widget tools above each widget are rounded like the rest (concentric with the widget corners).
- macOS: rows of long dialogs (settings pages such as Integrations and Widgets) could still vanish and come back while scrolling. Dialogs are their own stacking context, their scrolling areas get their own layer, and the settings no longer make the browser re-blur the page behind them.

## [0.4.0] - 2026-11-23

### Upgrading from 0.3.10

- Pull and recreate NasDash with the same data mount. On first start, the header becomes widgets on every page: the search, the page menu and the buttons are placed where your header showed them, and the rest of each page moves down by the header's height, so your pages look the same. The previous pages file is kept as `pages.v5.json` next to `pages.json`. Roll back by recreating the recorded `0.3.10` image and putting `pages.v5.json` back as `pages.json`.
- The site title is no longer shown in the header.
- A menu with many pages can take a second line where the space between its pages used to shrink: widen the menu widget in edit mode, choose how many pages it shows, or gather pages in sub-menus. The menu takes all the room between the search and the buttons, as before.

### Added

- The header is made of widgets: **Search**, **Page menu** and **Buttons** (hide information, edit mode, settings, account). Move them anywhere on a page, use them several times; every search widget shows the same search and every menu the same pages. The search and the menu are resized like any widget; the buttons widget takes the grid columns it needs and its account stretches to fill them. The menu keeps the spacing between its pages and goes to a new line when it is full, or after a chosen number of pages per line (fewer when the widget is too narrow). Its settings are shared by every menu of the dashboard, unless one is set to keep its own (“This menu only”): one of four styles (tabs, capsule, segmented, icons), icons, alignment, how many pages it shows (the others unfold from a last “Others” button) and sub-menus, which gather pages under a name and unfold them. A header that was split around the title becomes two menus, each with half of the pages. In edit mode the menu's pages are still reordered and renamed in place, the unfolded ones too; a bin next to each name deletes a page after a confirmation, and the “+” among the widget's controls adds one. Every page keeps at least one menu and exactly one buttons widget (searches and menus can be added several times), and new pages start with all three.
- The search looks through every widget of the page: case, accents and one typo are forgiven, all the words typed must appear, and the widgets that do not match step aside while the others move up. Searching a category's name shows the whole category.
- Each widget can show or hide its own title, whatever the general setting: the eye next to its title in edit mode. Header widgets hide theirs by default.
- Phones: a new header with the page's name in large type and round glass buttons for the search and the menu; the menu opens as a glass sheet from the bottom with the pages and the actions. Swipe left or right to change page; dots at the bottom show where you are (seven at most, sliding with the page shown). Narrower side margins.
- NasDash can be installed on a phone's home screen (Safari: Share, Add to Home Screen) and opens full screen.
- Devices widget: in edit mode, a grip beside each machine's name shows it can be dragged; drag the machines into the order you want (#167).

### Changed

- The edit bar is one glass capsule (state, undo, redo, add, cancel, save); on phones and tablets it keeps only icons, and the Widgets / Order switch is a segmented control across the line with its explanation behind an ⓘ.
- Corners (Appearance) now shape the edges of widgets, including the header widgets (search field, buttons, account, menu highlight), the Docker containers and tabs, and the floating controls: the phone header's search and menu buttons and its search field, the edit bar and its buttons (rounded like the header buttons), the page dots' outline (sizes and places unchanged); what sits against an edge follows it concentrically, while the rest inside widgets and the interface around them (dialogs, menus, settings, dock) keep their own corners.
- Phone menu: after nine pages, the page list scrolls inside the sheet.
- Opening a page for the first time no longer shows an empty page for a moment: the previous page stays until the new one is placed.
- Phones and tablets in edit mode: a widget's controls sit on its title's line, against the right edge, with the title's note just before them, and move to a line of their own above only when the line is too short; the widget library opens as a full-width sheet.
- Widgets without a title of their own (Docker explorer, container list, network tools, topology) can show their name as a title, from its eye in edit mode, and rename it.
- Design harmonised: with the default theme, hovers, wells and icon tiles are the same light veil as in every other theme (some were darker, some lighter); text fields focus like the search (a firmer hairline, no coloured ring); choice chips (Docker hosts and others) are neutral tiles without tint or outline; drop shadows behind posters, covers, service icons and widget controls are gone; container updates lose their row lines; playlist rows have one thin line between them (it was drawn twice, and once above the list); the Docker containers widget's hover takes its status dot in, rounded.
- A widget title keeps its width: its note goes beside it while both fit, otherwise on the next line; the phone search is a glass capsule like the header's buttons; the network tools' fields are as large as the search.
- Moving the pointer over a page no longer makes blurred surfaces shimmer along their edges (a widget now stands above its neighbours only when something of it reaches over them).
- Phones: a swiped page follows the finger exactly and leaves on the side it was pushed to while the next one comes in; the pages on either side are loaded ahead, so the next one is never empty.
- Public demo on phones: the welcome and the reset are in the menu (⋯) instead of a floating chip over the page dots and the edit bar; the demo's menu gathers its pages in two sub-menus.
- Public demo: the films, series, soundtracks, books, comics and photos are real, freely licensed works with their real posters, covers and pictures (Blender Studio open movies, Standard Ebooks, Pepper&Carrot, NASA; credits in `public/demo/art/CREDITS.md`) instead of invented titles and drawn placeholders.

- Entering edit mode moves the page less: title rows keep their height (the widget controls show over their corner when the pointer is on a widget), and only hidden titles, shown in edit mode, make room for themselves.
- Header widgets look like the other widgets: the search field, the buttons, the account and the segmented menu's track take the widgets' surface and follow Appearance (opacity, blur, outlines, soft edges); the segmented menu shows the page in the accent colour, like the other styles; the account shows its icon alone when the name would not fit whole.
- Phones: the header's search and menu buttons and its search field take the widgets' surface and follow Appearance (opacity, blur, outlines, soft edges), and the field's search icon is sharp again (the blurred field covered it). The settings fill the screen, with the sections as grouped rows, a back button and controls at finger size (fields at 16 px, so iOS does not zoom in); swiping scrolls the settings only, never the page behind (the page is held still while any dialog is open on a phone). In edit mode, a widget's tools are separate buttons on the widgets' surface instead of a dark box; in Order, each row is the widget's icon and name, its eye, then a handle to drag it (or Space and the arrow keys): the move arrows are gone.
- Public demo: the bookmarks are real sites (Wikipedia, Internet Archive, OpenStreetMap, Debian, KDE, F-Droid, Mozilla, EFF) with their own icons, shipped with the demo.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Network map on phones: it opens as a map, as on a computer, instead of switching to the list by itself, and is laid out for the phone's width (narrower cards, two per row in each group, thinner margins) so it no longer overflows or needs sideways scrolling; its list and zoom buttons sit above it instead of over its first heading. Computers keep the same map.
- Network map: links no longer run along the map's very edge, where the last few pixels of their path (bottom or right) were cut.
- Ticking several tasks quickly (or changing any widget outside edit mode while a save was on its way) could undo the latest change at once: saves of a page now follow one another and keep what was changed meanwhile.
- Phones followed the theme's card opacity, radius and font instead of the ones set in Appearance when their own phone values had never been changed.
- Resizing the page menu beside the buttons: in edit mode the menu shows its own width (the columns the buttons leave are taken only outside edit mode), so what is resized is what is saved, and the buttons never keep columns the menu was widened into.
- First-run guide: a music server (Navidrome…) offers the music widgets instead of the video ones; every integration now belongs to a family of the guide, checked by a test.
- Long dialogs (settings pages such as Integrations and Widgets) no longer lose rows that vanish and come back while scrolling: dialogs no longer blur their own backdrop (their surface is opaque), and the overlay's blur and the phone menu sheet's sit on a layer behind their content. On phones, the settings list's scroll bar runs along the screen's edge instead of over the rows.

### Removed

- The Header settings (title, logo, font and animation of the title, element order, split menu, tab icons) and the mobile header settings: the header widgets and their own settings replace them.

## [0.3.10] - 2026-11-17

### Upgrading from 0.3.9

- Pull and recreate NasDash with the same data mount; nothing to migrate. Roll back by recreating the recorded `0.3.9` image.

### Changed

- The ports widget can take every width, from 3 columns to the whole page.
- Recently added: the posters of the grid (and under the featured title) keep their size as the widget widens; a wider widget adds a poster per line instead of resizing them all.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Bookmarks, the *arr status, Docker containers and actions, Tailscale, DNS, photos, machines, custom API figures, notification bubbles and large library shelves: their tiles again sit side by side as soon as two fit, instead of staying in one column with empty space beside it (regression in 0.3.9).

## [0.3.9] - 2026-11-17

### Upgrading from 0.3.8

- Pull and recreate NasDash with the same data mount; nothing to migrate. Roll back by recreating the recorded `0.3.8` image.
- Viewers limited to chosen widgets do not see the new Uptime, Requests, Notifications and Reading widgets until you add them in **Settings → Users and access**.
- Approving or declining Seerr requests from the widget needs an API key with the right to manage requests. Request posters load from TMDB in the browser; reading covers are relayed by NasDash, so the services' keys stay on the server.

### Security

- Next.js 16.4.6 (GHSA-mfr8-8qww-v76h, moderate).

### Added

- **Uptime** widget (Uptime Kuma): every monitor of a status page with its state, its latest checks and its 24-hour uptime, grouped like the page; full or compact, only the problems if you like, all the monitors or only those you choose (per widget); the latest checks fill the width of the widget and start at the same place on every line (or right after each name). No account needed.
- **Requests** widget (Seerr, Overseerr, Jellyseerr): how many requests wait, are on their way or arrived, the latest ones with their poster and who asked; administrators approve or decline a pending request in place, after a confirmation.
- **Notifications** widget (ntfy topics or Gotify applications): the latest notifications by priority, with their link; four styles (lines, compact, bubbles, timeline), only the important ones if you like, title only, two lines or the whole text, grouped by source, with a dot on what arrived since you last looked.
- **Reading** widget (Audiobookshelf, Kavita, Komga): what is being read or listened to with its progress, and what was added, as covers (relayed by NasDash, the server's key stays private) or a list.
- The clock and the weather can have their own style per widget, or keep following Settings → Widgets. The clock can also be aligned left, centred or right.

### Changed

- **The dashboard appears sooner.** Its first requests start with the page instead of after the JavaScript, the grid library loads straight away, and the widgets are shown as soon as they are placed instead of waiting for the slowest one's data (they finish loading in place).
- **Every widget fits every width**, from 3 columns to the whole page, and lays itself out more compactly when narrow (the media, music, Docker, network and new widgets included). Every column count between them is offered (no skipped size). Only the Docker explorer, the network topology, ports and the web page keep their larger minimum. The clock grows with its widget; service tiles keep their size on a wide widget instead of drifting apart; hero cards, cover strips and news cards fit narrow widgets.
- **Items keep their size as a widget widens.** Once every cover, tile, card or figure fits on one line, a wider widget leaves room on the right instead of making them shrink and grow again with every column (reading, service categories, music covers, news, markets, bookmarks, photos, Docker, machines, rails and shelves).
- A list cut by a "how many" setting always says how many are hidden and shows them on demand (+N more): requests, notifications, downloads, recently played and what is being watched.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- To-do: the **+** next to the field adds the task, like Enter.
- Timer: a large round button starts, pauses and resumes, and starts the last duration again once it is over (no need to pick one); the durations are filled chips with white text, kept on one row with the field for another duration and wrapped only when the widget is too narrow.
- Listening, Recently added and the music library at 3–4 columns: the cover above the text, the card as tall as its content (no longer cut at the top), figures never cut and their unit never alone on a line.

## [0.3.8] - 2026-11-08

### Upgrading from 0.3.7

- Pull and recreate NasDash with the same data mount; nothing to migrate. Roll back by recreating the recorded `0.3.7` image.
- Viewers limited to chosen widgets do not see the new ones until you add them in **Settings → Users and access**; viewers without a limit see them on the pages they can open.
- Updating containers from the Container updates widget needs a What's Up Docker account with the `rw` role and a Docker or Docker Compose trigger in WUD; with a read-only account the widget only lists updates.

### Added

- **Syncthing** widget: whether each folder is up to date, how far a sync has gone and what is left, folders in error, the connected devices and the transfer rate. Full or compact, every folder or only the active ones, folders of your choice hidden. Read only, with Syncthing's API key.
- **Internet speed** widget (Speedtest Tracker): the latest download, upload, ping and jitter, the curve of the recent speeds or pings and, for administrators, a button that starts a test. Full or compact, Mbit/s or MB/s, and the share of your subscription's speed the latest test reached. Needs an API token that reads results (and runs tests, for the button).
- **Container updates** widget (What's Up Docker): which containers have a newer image, from the current version to the new one, major jumps first, with app icons and the release notes when the registry gives them; how many rows show is set with a slider, the others one click away. Administrators update one container or all of them from the widget, through WUD's Docker or Docker Compose trigger, after a confirmation that warns about major versions (it can be turned off). Needs a WUD account with the `rw` role when WUD has authentication.
- **Notes**: a short note written in place by an administrator, with headings, lists, bold and links. **To-do**: a short list ticked, added to and cleared in place. **Countdown**: the days left until a date, or a timer that rings in the browser, with three durations at hand, any other typed on the spot, durations kept or removed in edit mode, and three looks (standard, large, and animated: a little tomato walking to its flag, still when paused). **Web page**: another site inside the dashboard, sandboxed, from 160 to 4,000 pixels high; it loads once on screen, stays loaded five minutes after its page is left, then is unloaded (sites that refuse to be framed stay blank, and an http page cannot show inside an https dashboard).
- The three new connections have their own sections in **Settings → Integrations** and their place in the first-start guide; the public demo shows every new widget with fictional data.
- For contributors, the **integration kit**: one data route, one widget shell and one list of families shared by service integrations, `npm run new:integration` to write a new one, and `scripts/i18n-add.mjs` to add interface texts to the five languages at once (`src/integrations/README.md`).

## [0.3.7] - 2026-10-29

### Upgrading from 0.3.6

- Pull and recreate NasDash with the same data mount; nothing to migrate. Roll back by recreating the recorded `0.3.6` image.
- If you use an uploaded wallpaper, it now shows on the sign-in screen, so anyone who can open that page can see this one image. Choose a bundled wallpaper, or none, to keep it behind sign-in.

### Changed

- The sign-in screen looks like the dashboard behind it: its theme, and its wallpaper, an uploaded one included (served alone by `/api/setup/wallpaper`, every other upload stays behind sign-in), or the theme's background when it has none.
- While the dashboard loads, the wallpaper of the last visit shows instead of the theme's background.

## [0.3.6] - 2026-10-29

### Upgrading from 0.3.5

- Pull and recreate NasDash with the same data mount; nothing to migrate. Existing installations keep their settings, security mode, accounts and pages, and do not enter the first-run guide. Roll back by recreating the recorded `0.3.5` image.
- Only new installations start private, ask for the setup code printed once in the container logs, and open the guide.

### Added

- First start: a new installation opens on a sign-in screen asking for the **setup code** the container prints once (`Setup code: XXXX-XXXX-XXXX`), then a five-step guide: your administrator password, language and look (light or dark, wallpaper), integrations, the widgets of Home, and access (private or open to read). The guide can be skipped once the password is set; `NASDASH_ADMIN_PASSWORD` still sets the first password instead of the code.
- Five wallpapers drawn for NasDash in its colours (aurora, dusk, mist, waves and a light dawn), generated by `scripts/generate-wallpapers.mjs` under the project's licence, offered in the guide and in **Settings → Appearance → Wallpaper**. The sign-in screen shows the chosen one when it is a provided wallpaper, else the default one: an uploaded image is never shown before signing in.
- A short tour of the dashboard after the guide: the page darkens, one button stays lit, and a bubble explains pages, widgets, edit mode, adding a widget, settings and hiding sensitive information. Skippable from every bubble, replayable from **Settings → Help**.
- **Settings → Appearance → Wallpaper veil** darkens the wallpaper (lightens it in light mode) so widgets stand out. With a background blur, surfaces now get light translucent hairlines and keep the wallpaper's colours, like the sign-in card.
- Empty pages: administrators get a dashed slot where the first widget will go; it enters edit mode and opens the widget library.

- Public demo: one page per theme (Home, Services, Machines, Docker, Network, Media, Downloads, Music, Feeds) showing every widget type, on the aurora wallpaper with the glass appearance, widget titles shown. Its welcome now uses NasDash's own glass and buttons, says what is safe to try, and offers the dashboard tour or free exploration.

### Changed

- New installations start private, without sample devices, services or Docker host, on one Home page holding a clock and the weather, with a wallpaper, its veil, surface blur, transparent cards and the Lucide icon set. Existing installations keep their settings, mode and pages.
- The sign-in screen and the guide use the dashboard's own fonts, buttons, fields, settings layout, widget-library cards and glass (read from Appearance), so arriving on the dashboard does not change the look.
- No `viewer` account is created on a new installation: it is created when public mode is chosen (in the guide or in Settings), since its permissions are what anonymous visitors see. Existing viewer accounts are unchanged.
- The sign-in screen is redrawn: the wallpaper, the logo and name, the time, one card, and the documented recovery command behind **Forgot it?**.

### Removed

- The **Getting started** checklist on Home, replaced by the first-run guide and the tour.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- The container list shows exactly the number of rows chosen in its settings; the next container no longer peeks out at the bottom.
- In edit mode, Network tools no longer shows a second title above its own; its refresh button joins the widget's controls.
- The network map's edit tools sit above the map instead of covering its top.
- Several Gluetun, NUT and apcupsd connections can be saved; adding one no longer replaces the previous one.

## [0.3.5] - 2026-10-28

### Upgrading from 0.3.4

- Pull and recreate NasDash with the same data mount; nothing to migrate. Roll back by recreating the recorded `0.3.4` image.
- A Proxmox node that **Test and list the machines** added a second time can be removed from the device list; it is no longer offered again.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Proxmox: **Test and list the machines** no longer offers, and adds a second time, a node already added from the device editor (#142). A denied metrics request now also says where Proxmox grants the API token its own permission.

## [0.3.4] - 2026-10-28

### Upgrading from 0.3.3

- Back up the data directory, then pull and recreate NasDash with the same data mount. No data migration is required; accounts, integrations and saved pages are preserved.
- The new VPN and UPS widgets need a connection under **Settings → Integrations** (VPN tunnel, UPS). Gluetun's control server must be published with an API key whose role reads the VPN status, public IP and port forwarding; a NUT or apcupsd server must allow NasDash's address. See the documentation pages *Gluetun (VPN)* and *UPS (NUT, apcupsd)*.
- Recreating a Gluetun container leaves the containers that use its network without network until they are recreated too; the VPN widget now names them.
- Rolling back to the recorded `0.3.3` image preserves the data format; saved VPN and UPS connections and widgets are then ignored.

### Added

- VPN widget for Gluetun: whether the tunnel holds, the city and country where traffic leaves it, the public address, the exit network and the forwarded port; administrators can restart the tunnel after a confirmation. Connect Gluetun's control server under **Settings → Integrations → VPN tunnel** with an API key, a username and password, or no authentication. NasDash only reads the VPN status, public IP and port forwarding routes, never Gluetun's settings route, which contains private keys. The address and the port can be hidden per widget; viewers need the VPN widget permission. It lists the containers that go through Gluetun (`network_mode: service:gluetun`), read from the saved Docker hosts for viewers who may read containers, and names those left without network after Gluetun was recreated, until they are recreated too. When Gluetun could not look up the exit address again after a restart, the tunnel shows as connected with the address said to be unknown.
- UPS widget, for units read through Network UPS Tools (Synology, QNAP, TrueNAS, Unraid, Proxmox, Linux or a NUT container; thousands of USB models, including those without any display) or apcupsd: on mains or on battery, battery charge and runtime, load in watts, line voltage, the estimated time before the automatic shutdown (from the server's thresholds), time on battery, the last switch to battery, and plain warnings for a battery to replace, an overload or a lost UPS. Connect it under **Settings → Integrations → UPS** with the server's address; reading is read-only and needs no account. A NUT server with several UPS lets each widget choose one. It has a full or a compact style; each part can be hidden (battery bar, runtime, automatic shutdown, load, line voltage, power events); optional details show output and battery voltage, line frequency and temperature. Both widgets stay readable at their narrowest width. An implausible UPS output voltage (some CyberPower units report a raw register through NUT) is left out.

### Changed

- The weather widget's rain falls as separate drops on two depths instead of a sliding stripe pattern, and follows how hard it rains: drizzle and light showers, steady rain, downpours and storms.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Downloads: a paused download no longer drops out of the widget behind seeding torrents, so it can be resumed from the Downloads widget and the queue keeps showing its real state.
- Downloads: after **Pause all**, the button offers **Resume all** for every torrent client. qBittorrent 5.2+ pauses its session (each torrent keeps its state); Transmission and Deluge stop each torrent; torrents already stopped are started again by **Resume all**. Per-item buttons are hidden while a whole SABnzbd or NZBGet queue is paused, since they could not resume it.
- qBittorrent 5.2+ with a username and password connects again (new login answer and session cookie name).
- LibreHardwareMonitor: Intel integrated graphics now appear (usage of the busiest engine, such as video decoding while a media server transcodes, and temperature when reported). Glances: Intel graphics named after their chip are recognised as integrated graphics.
- Info bubbles (ⓘ) no longer stay on screen after the pointer has left: a focus left by a click, coming back with the window, no longer reopens them, and scrolling under a still pointer or tapping elsewhere closes them. The keyboard still opens them; Escape closes them.
- Music activity: in covers mode, played tracks are shown as covers like the albums, and the display choice is offered for every content.
- Now playing: the search button sits in the card's corner and the first line of text keeps clear of it on narrow widgets and phones.
- Weather settings: a city search that finds nothing now says so (in the demo, which cities it offers) instead of showing an empty list.

## [0.3.3] - 2026-10-27

### Upgrading from 0.3.2

- Back up the data directory, then pull and recreate NasDash with the same data mount. No data migration is required; accounts, integrations and saved pages are preserved.
- A Proxmox HTTP 403 still requires the appropriate read permissions on the Proxmox user and API token. Use **Test metrics** on the selected machine to check them.
- Rolling back to the recorded `0.3.2` image preserves the data format but restores the older dependencies, including the security advisories fixed below.

### Security

- Update Next.js to 16.4.3 to address the image optimization, Server Actions and cache advisories (GHSA-2464-fhr4-w9xw, GHSA-p3m5-59mp-jv5r, GHSA-673q-mjm6-r5xr). Update the vulnerable transitive Zod dependency to 4.6.7; production and development dependency audits pass.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Proxmox devices can test the selected node or VM/LXC metrics directly, independently of machine discovery. A denied metrics request now explains the required `Sys.Audit` or `VM.Audit` permission and the API token's separate permissions (#142). Storage access remains optional; granting remote permissions is still an operator action.

## [0.3.2] - 2026-10-22

### Upgrading from 0.3.1

- Pull and recreate NasDash with the same data mount; nothing to migrate. Roll back by recreating the recorded `0.3.1` image.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Much less CPU in the browser on pages with media widgets: poster loading sweeps no longer run forever on posters out of view (a page of media widgets went from about 14 % of a CPU core to under 1 % at rest, measured). Loading sweeps, rain, snow and the status pulse now animate with `transform`/opacity only, which the GPU handles without repainting.

## [0.3.1] - 2026-10-22

### Upgrading from 0.3.0

- Back up the data directory, then pull and recreate NasDash with the same data mount; no data migration. Saved pages, widgets and settings are kept; the new **Below** choice of Recently added starts as a row, as before.
- To roll back, recreate the recorded `0.3.0` image with the same data mount; it ignores the new setting.

### Added

- Widget library: pick several widgets, then add them together; they are placed one after the other without overlapping.
- Header menu in edit mode: drag pages into order, rename a page in place (pencil on hover, or a double click) and create a new page with the **+** at the end, without opening settings.
- **Recently added** in the featured display: the titles below scroll with arrows when there are more than fit, or show as a grid (**Below**: row or grid).

### Changed

- **Coming soon** is marked **experimental** in the widget library: its sources and matching are still being refined.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- **Recently added**: the featured display showed only the titles that fit (the row could not be scrolled with a mouse); the featured title counts as one of the chosen number.
- **Playlists** (Jellyfin, Emby): opening a playlist now reads it as an account allowed to (its owner or one it is shared with) instead of the first account, which the server could refuse; a refused read says so instead of looking empty.
- **Photo library stats** and the other figure rows (*arr status, queue, indexers, music library) adapt to narrow widgets: no stray separator when figures wrap, storage and totals wrap instead of being cut, per-account figures go under the name.

## [0.3.0] - 2026-10-22

### Upgrading from 0.2.5

- Back up the complete data directory, then pull and recreate NasDash without deleting data or volumes. Accounts, credentials, integrations and saved pages are preserved; no automatic data migration is introduced. New connections and settings are added only when you use them.
- Readers whose accounts list allowed widgets explicitly do not see the new Media, Music, Downloads, Photos and Custom API widgets until an administrator grants them in **Settings → Users and access**; readers without a list are unaffected. Music playback and download controls need a signed-in account; pause and resume are for administrators.
- When the new widgets are configured, the NasDash server contacts the saved media, music, photo, *arr and download servers and custom APIs. **Coming soon** with catalogues also contacts `api.tvmaze.com`, `kitsu.app`, `graphql.anilist.co` and, with a TMDB connection, `api.themoviedb.org` (only TVDB/IMDb ids and searched titles leave the server). Allow these destinations if outbound traffic is restricted.
- Requests that change something (saving, controls) must now come from the exact host and port NasDash is served on. Behind a reverse proxy, keep the original `Host` header (the default of common proxies).
- To roll back, recreate the recorded `0.2.5` image with the same data mount. Version 0.2.5 ignores the new widgets, connections and settings; remove those widgets first for a clean page, or restore the pre-upgrade backup if the exact earlier state is required.

### Added

- **Media** widgets for Jellyfin, Emby and Plex: **Recently played** (what plays now large over its art, then what was watched lately with where it stopped), **Media library** (totals, one card per library with rotating covers and what arrived this week) and **Coming soon**.
- **Coming soon** reads up to three sources in a chosen priority: the *arr calendars (episodes, movies with their cinema/digital/physical release, albums), the series of a Jellyfin, Emby or Plex library (next episodes from TVMaze) and public catalogues (TVMaze, Kitsu, AniList, TMDB with a TMDB connection) as a watchlist searched from its settings or as discovery; **Airing** and **Announced** tabs, pages.
- **Downloads** widgets, in their own section of the widget library, with Sonarr, Radarr, Lidarr, Prowlarr and qBittorrent, Transmission, Deluge, SABnzbd, NZBGet connections: **Download queue** (progress and state read live from the download client, last imports at rest), **Download clients** (speeds, items, space), **Indexers** (Prowlarr requests, grabs and failures) and **\*arr status** (versions, health, free space per media root folder).
- Administrators pause and resume a download, or a whole client, from the queue and the client widgets.
- **Music** widgets for Jellyfin, Emby, Plex and Navidrome (and other Subsonic servers): **Listening** (the track over a blur of its cover, what comes next), **Music activity** (albums added, albums played, tracks played, or all three as pages), **Music library** (artists, albums, tracks, hours, genres, the week's albums), **Most played** (albums, tracks, or both as pages) and **Playlists**.
- **Music playback** in the browser for signed-in users: play an album, a playlist or a track from any music widget; **Listening** shows it with its controls, seek and queue, searches tracks, albums and playlists, and steers Jellyfin and Emby players. Each music widget can turn its play buttons off.
- **Photos** widget for Immich and PhotoPrism (slideshow, grid, mosaic, strip; random, recent, favorite, album or "on this day") and **Photo library stats** (photos, videos, albums, people, storage, photos per year, the last 30 days) with new **Piwigo** and **LibrePhotos** connections.
- **Custom API** widget (experimental): any JSON API saved in Settings → Integrations, its values picked by clicking them in the API's answer and shown as figures, gauges, lists or tables.
- **Bookmarks** widget with folders (up to eight levels, icons and notes) as a folding tree, tiles or icons, with search and drag and drop.
- **Technitium DNS Server** as a third source of the DNS widget, which now names the server (and Technitium node) its figures come from (#130).
- Markets: symbols are put in order by drag and drop.

### Changed

- News feeds, Recently added and Recently played spread their rows in columns when the widget is wide.
- Content widgets ask their service only once they are first on screen; photos stop changing while the browser tab is in the background.
- Deleting a bookmarks folder keeps what it holds by default (moved up one level).
- Settings dialogs: segmented choices drawn inside one frame; a connection named after its service no longer reads "Jellyfin · Jellyfin". Numbers follow the interface language.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Loading indicators (action buttons, searches, play buttons) were invisible: they spin again.
- Media and *arr widgets read a cleared setting as unset: turning **Show who is watching** off works.
- Posters keep a day in the browser cache; widgets dim their previous answer while a changed setting loads.
- Requests to services name their client (`User-Agent: NasDash`): APIs such as GitHub's refused them.
- Site icons of bookmarks and feeds are sharp; bookmark icons show in edit mode for a widget not saved yet.
- The Immich connection test only needs the permission the widget uses (`asset.read`).
- Emby, Plex, Immich, Piwigo, Deluge and SABnzbd requests checked against their APIs: paged Emby users and folders, Plex search and music sorting, Immich paging, Piwigo counting photos and videos together, no daily figure shown as a total.

### Security

- Requests that change something must come from the same host and port: a page served by another service on the same machine can no longer act with a NasDash session.
- Photos, covers and audio are served only through the widget that listed them, to accounts allowed to see it; library addresses and links are sent to administrators only.
- Custom API samples never show the configured credentials; public catalogue answers are size-bounded and service requests never follow redirects.

## [0.2.5] - 2026-10-15

### Upgrading from 0.2.4

- Back up the complete data directory, then pull and recreate NasDash without deleting data or volumes. Accounts, credentials, integrations and saved pages are preserved; no automatic data migration is introduced. New settings (feeds, market watchlist, quotes) are added only when you use them.
- Readers whose accounts list allowed widgets explicitly do not see the new Ad blocking (DNS) widget until an administrator grants it in **Settings → Users and access**; readers without a list are unaffected.
- The network map's editing tools moved from the page header into the map, in edit mode.
- When content widgets are configured, the NasDash server contacts the saved feeds, `query1.finance.yahoo.com` (markets and currency rates), `zenquotes.io` (optional quotes) and the saved Pi-hole/AdGuard Home servers. Allow these destinations if outbound traffic is restricted.
- To roll back, recreate the recorded `0.2.4` image with the same data mount. Version 0.2.4 ignores the new widgets and settings; remove those widgets first for a clean page, or restore the pre-upgrade backup if the exact earlier state is required.

### Changed

- Machine widgets name measures by their kind only (CPU, RAM, GPU, iGPU, Disk); disk and GPU names appear only when a machine has several, and full names stay in tooltips. Integrated graphics are shown as iGPU, and the Device widget can hide either graphics chip when a machine has both.
- Measure names always sit on the left and values on the right: when they collide, values move to the next line, spread from edge to edge, and a name too long for its line is shortened with an ellipsis instead of wrapping. One-measure widgets keep the machine name visible beside a disk or GPU name.
- The Docker hosts widget now includes the running/stopped container counters. Existing pages keep their counters widget until it is removed (a button offers it in edit mode); new Docker pages no longer add it.
- Docker image and volume rows are more compact on small screens, and expanded details use the same background as the search fields.

### Added

- Docker hosts can be edited (an empty API key keeps the saved one) and reordered by drag and drop from the Docker hosts widget.
- Content widgets (#98 for markets): **News feeds** (RSS/Atom; list, headlines, cards, magazine), **Markets** (stocks, indices, currencies and crypto from Yahoo Finance; list, bars, chart, tiles, ticker), **Quotes** (your own quotes and an optional online source, six typographic styles) and **DNS blocking** (Pi-hole v6 and AdGuard Home; bars, chart, ring, compact, complete, with pause and resume for administrators).
- Feeds, the market watchlist and quotes are saved once in Settings → Widgets; each widget picks what it shows. Pi-hole and AdGuard Home connections are added in Settings → Integrations, several of each if needed.
- Market symbols are found by searching a name (Bitcoin, Apple, CAC 40…). Cards and tiles show page by page or in a scrolling row, with an adjustable number per page.
- Every content widget can be resized down to the narrowest width, and its dialog links to its shared settings.
- Markets can show prices in each symbol's own currency or converted into one of 16 currencies (US dollar, euro, pound, Swiss franc, yen…) at the current rate; the percentage stays the market's own.
- The Ad blocking (DNS) widget lets you choose its figures: total queries, blocked queries, blocked share, listed domains, active clients.

### Changed

- Widgets that are not set up yet show a short explanation and one button to the place to configure them.
- The network map's editing tools (node, group, link, generate) moved from the page header into the map, in edit mode. The empty map explains that it can be drawn by hand and that generation needs services or machines and gives a first draft.

### Security

- Visitors no longer receive the addresses of saved feeds or of Pi-hole, AdGuard Home, Immich and PhotoPrism connections. The DNS widget has its own visitor permission, like Tailscale. Content widgets only fetch sources saved by an administrator.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Network ports seen both as a NasDash service and as a Docker container port appear once, under the service name; stopped containers are listed last under their own heading (#115). Thanks to @emile-bodin for the report and the proposed fix (#116).
- The weather widget no longer replaces the forecast with an error after a brief network failure: it keeps the last forecast, retries within minutes and asks the weather service less often.
- Main action buttons (Save, Done…) keep their colour on hover in every theme instead of turning dark.
- Market rows with aligned columns no longer leave an empty column when the widget is narrow or curves are hidden.
- Adding a saved connection and copying a quote work when NasDash is opened over plain HTTP on a LAN address.
- Show progress while a Docker host is added, opened or removed: a new host is selected at once, its chip shows a spinner while its containers load and an alert when it cannot be reached, and confirmation buttons show a spinner while they run.

## [0.2.4] - 2026-10-13

### Upgrading from 0.2.3

- Back up the complete data directory, then pull and recreate NasDash without deleting data or volumes. Accounts, credentials, integrations and saved pages are preserved; no automatic data migration is introduced.
- The supplied Compose examples now make the Docker proxy optional. Existing proxy installations must retain their current Compose service or use `--profile docker-proxy` when recreating the supplied stack. Portainer, Dockhand and Docker-compatible API/socket connections work without this proxy; keep the existing data mount.
- Forwarded client addresses are trusted for rate limits only when `NASDASH_TRUST_PROXY=true` is explicitly set behind a trusted proxy. Direct installations need no override.
- Existing temperature selections now refer to CPU temperature; GPU temperature has its own choices and alerts when available. Demo edits survive reloads: use Reset to restore the fictional workspace.
- To roll back, recreate the recorded `0.2.3` image with the same data mount; restore the pre-upgrade backup if the exact earlier state is required. Rollback also restores the earlier behavior and omits this release's security and reliability fixes.

### Maintenance

- Refresh compatible React, service telemetry, UUID and browser-test dependencies; retain the Node 22 baseline.

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Require explicit trusted-proxy configuration for forwarded rate-limit identities and limit failed login attempts per account independently.
- Tighten explicit reader allowlists and private configuration recovery; keep private assets and calendar connection details protected while preserving existing access-list compatibility.
- Preserve related configuration files on reported save failures, validate local calendar dates and upload filenames, and record the application version in standalone backups.
- Refresh monitoring connection contexts after endpoint or credential changes, recover Glances API-version changes, preserve independent storage volumes, reject invalid responses, and prevent older collections from overwriting newer readings.
- Keep failed machine collections visibly unavailable with stale readings, and show calendar feed and initial configuration failures instead of indefinite loading or a silent empty view.
- Parse iCalendar time zones, recurrence rules and exceptions with bounded expansion, including folded and escaped text.
- Translate Docker diagnostics and operation errors across all five languages; distinguish denied socket access, invalid responses and unavailable sources. Preserve forms after failed saves or deletions and show inspect/action errors.
- Resolve Docker actions to an exact container, restrict fictional engine/device data to demo mode, and compare normalized image identities before offering removal.
- Normalize Docker resource responses across HTTP APIs, Unix sockets, Portainer and Dockhand; retain visible image tags, digests and identifiers, including untagged images, and refresh image/volume confirmations and presentation.
- Keep integration form fields labelled for assistive technology, support media address copying on trusted HTTP LANs, and prevent secondary-link tooltip overflow on narrow screens.

### Changed

- Keep Device and Metrics bar/chart names on the left and all statistics on the right, on one line when they fit. Wrap within the available width while preserving readable captions and full values.

- Unify dashboard dropdowns with the existing NasDash selector, improve popup positioning and keyboard focus (including Tab immediately after opening), and label every selector. Place Docker page selection in the responsive table header and usage counts beside Refresh, replace the repeated footer explanation with the existing information bubble beside the image/volume title and remove its decorative icon, use red for unused resources, and default to five rows on mobile while retaining explicit page-size choices. Remove duplicate CPU/GPU metric captions; keep the GPU-model option where it adds information.

- Rework Docker image/volume lists with search, usage filters, sorting, 5/10/25/50-item pagination, expandable metadata and page-scoped selection. Keep deletion confirmations readable, preserve only failed targets for retry, and adapt to narrow widgets and mobile widths using the existing appearance tokens. Include fictional unused resources in the isolated demo.

- Keep fictional demo edits in a temporary browser-tab workspace across reloads and server-worker changes, with serialized requests and an explicit Reset restoring fixtures. Browser session storage is required for reload retention; direct cookie-only demo API clients keep temporary process-local state.
- Separate CPU and GPU temperature choices in device and metric widgets when the source supplies GPU temperature. Keep existing temperature selections as CPU temperature, with independent display options and thresholds; preserve readable labels in narrow layouts.
- Make the local Docker socket proxy an optional Compose profile. Portainer, Dockhand and Docker-compatible API/socket connections remain alternatives; document their configuration, permissions and resource operations in all five guide languages. Existing proxy users must keep their Compose configuration or enable the profile when recreating the stack, without changing the data mount.

## [0.2.3] - 2026-10-12

### Upgrading from 0.2.2

- No new data migration is introduced. Existing accounts, credentials, integrations, configuration and customized pages are preserved. Back up the complete data directory, then pull and recreate the container without deleting data or volumes.
- Storage defaults to host grouping; choose **By usage** to restore the previous fullest-first order, or **Manual** to arrange volumes with handles. Metric and display-group orders are saved per widget with the page.
- To roll back, stop NasDash and recreate the previous `0.2.2` image or recorded digest with the same data. That version ignores manual reading/group order and uses its previous Storage presentation. Restore your pre-update backup if you need the exact earlier configuration; upgrades from 0.1.x still follow the [0.2.0 migration guidance](#020---2026-09-30).

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Close secondary service-link bubbles after opening a destination or leaving the dashboard tab, while preserving hover and keyboard access. Match the pointer's hover border to the bubble and respect the ping-details setting for each secondary address, including legacy Tailscale links; show a loading state until its own result arrives.

- Recognize Glances' unnamed `k10temp` CPU temperature sensors on Synology DSM. Ignore non-temperature sensors and invalid readings while preserving existing CPU sensor priorities.

- Keep demo calendar trials in the current browser tab, so adding, editing and deleting fictional events work across stateless hosting instances. Reloading or resetting restores demo events; installed calendars retain server persistence. Exercise all five demo locales in required production browser CI without a calendar API.

- Edit or delete local events from calendar details on any page, including the upcoming-event list, and choose the date when adding or editing. Preserve event duration, reset each form, refresh the widgets after successful changes and keep failed changes open with a localized error. ICS events and viewer access remain read-only.
- Translate wallpaper and appearance-profile delete confirmations in all five languages; extend the interface-copy gate to confirmation labels with regression fixtures.

### Changed

- Reorder the Ring, Figure, Bar and Chart groups in the single-machine widget with named handles, without changing metric display formats. Keep the initial layout until a group is moved; save group order with the page, retaining positions for hidden groups. Charts move together with their history and range controls.

- Reorder readings within CPU, RAM, GPU, temperature, load, network and single-machine widgets in page edit mode, using mouse, touch or keyboard handles in figure/bar/ring displays. Storage adds **Manual** volume order; host/usage modes and charts disable dragging. Orders are saved per widget with the page, preserve temporarily missing readings and do not reorder the shared machines.
- Remove the doubled separator between shown-value options and danger alerts in machine-widget settings.

- Group Storage volumes by host and naturally sorted volume name by default, including existing widgets. Choose **By usage** in widget settings to restore the global fullest-first order. Keep each host's chart colour stable when volume usage or the sort mode changes; no data migration is required.

### Documentation

- Centralize user/operator guides on the dedicated documentation site, align all five languages with current integrations, composable pages, backups and first-install behavior, and replace duplicate repository guides with canonical links.
- Open the Custom CSS guide in the selected interface language and link startup permission diagnostics to the published installation procedure.

## [0.2.2] - 2026-10-10

### Upgrading from 0.2.1

- No new storage migration is introduced. Existing accounts, passwords, keys, integrations, configuration and customized names are preserved. Back up the complete data directory, then pull and recreate the container without deleting data or volumes.
- Startup now stops immediately when the configured runtime UID/GID cannot access the data directory, logos or existing files. On Synology, check the dedicated DSM account and shared-folder ACLs; a Compose `user: "UID:GID"` override must match the permitted identity. See [installation and permissions](https://docs.nasdash.lucas-homelab.fr/en/docs/getting-started/docker-installation).
- Generated initial passwords are logged once after their hashes are saved. Restarting or rebuilding never resets an existing account. If its password is lost, stop NasDash and use the offline recovery helper from 0.2.2 or later; recovery revokes that account's existing sessions and preserves the rest of the data.
- To roll back, stop NasDash and recreate the previous `0.2.1` image or recorded digest with the same data. That image retains the old first-login password initialization and has no offline recovery helper. Keep your backup for an exact pre-update restoration; upgrades from 0.1.x still follow the [0.2.0 migration guidance](#020---2026-09-30).

- Edit mode no longer moves the page: a hidden title takes no room and appears, with its eye, in a small bar of its own at the widget's top-left corner while the widget is hovered (not during a drag), level with the controls' bar on the right, both as far above the widget as a shown title and its controls (under the widget along the top of the page). Shown titles keep their place and their controls in both modes. The hovered widget comes forward, so its bars take precedence over resize edges.

### Fixed

- Opening a dialog no longer flashes the page behind it: the overlay fades in by its colour, and its blur fades on its own layer.
- A sub-menu of the page menu opened in edit mode closes when one of its pages is chosen, instead of staying in the window's corner.

- Initialize local accounts and persist their password hashes at server startup, so generated initial passwords appear before readiness or the first browser connection. Never announce a generated password after a failed account write; preserve existing passwords across restart.
- Abort Docker startup with an actionable runtime UID/GID diagnostic when the data directory, logos directory or existing files are inaccessible. Respect `NASDASH_DATA_DIR`, initialize files atomically, and retain non-root operation with supported Compose `user` overrides.

### Added

- Offline password recovery with hidden input and session revocation, preserving other accounts, access rules, keys, integrations and configuration.
- Synology/Container Manager installation, ACL, UID/GID and log guidance; a dedicated GitHub user-feedback template; required container regression checks for first-start credentials, recovery, custom UID/GID and denied mounts.

## [0.2.1] - 2026-10-10

### Upgrading from 0.2.0

- No new storage migration is introduced by this release. Existing pages, settings, integrations, credentials and customized names are preserved. English example names apply to fresh installations; saved French example names remain yours to rename.
- Back up the complete `data` directory before updating, then pull and recreate the container. Do not delete the data directory or run `docker compose down -v`.
- To roll back, stop NasDash, select the previous `0.2.0` image or its recorded digest and recreate the container using the same data. Italian is unavailable in 0.2.0; select another supported interface language before rolling back. Keep the backup if you need to restore the exact pre-update configuration.
- Upgrades from 0.1.x still follow the migration and rollback guidance under [0.2.0](#020---2026-09-30).

### Added

- A complete Italian interface, including the public demo, widgets, dialogs, settings and locale-aware formatting. Italian is saved as the instance language and accepted by the demo's `?lang=it` handoff; the website and all 54 documentation pages also maintain Italian versions.

### Changed

- Use English startup, authentication, persistence, backup and monitoring diagnostics. Supply English machine/service/topology names and translated official page labels on new installations, preserving existing customized names and files. The required i18n gate now checks log/default copy, and the container smoke test exercises English initialization and preservation across restart.
- Enable Vercel Web Analytics on the public Vercel-hosted demo; normal self-hosted installations and local demos keep analytics disabled.
- Refresh README, website and documentation previews from the current isolated demo, with reproducible capture and synchronization scripts.
- Patch Next.js and image/source-map dependencies to pass the production security audit. The full CI audit has one explicitly approved, development-only `braces` exception expiring on 24 October 2026; see `docs/DEPENDENCY_AUDIT.md`.

## [0.2.0] - 2026-09-30

The first release of the new NasDash: every page is a free grid of widgets, the whole interface is redesigned (Calme), integrations have their own page, machines get detailed metrics, and phones get their own layout.

### Upgrading from 0.1.x

- **Your data is migrated on first start, automatically.** Services, devices, Docker hosts, Tailscale and your pages are kept. The earlier files stay next to the new ones: `config.pre-integrations.json`, `config.pre-sources.json` and `pages.v*.json` / `pages.previous.json`.
- **Back up before upgrading:** `npm run data:backup` (or a copy of the `data` folder); from this version, Settings → Tasks and backups can also do it.
- **Rolling back:** stop NasDash, restore the backup with `npm run data:restore -- --from <folder> --force`, then start the `0.1.4` image again (0.1.x does not read the migrated configuration, so the restore is needed).
- The Classic interface is gone; the old `designStyle` setting is ignored.
- A Proxmox connection with a self-signed certificate needs "Accept a self-signed certificate" on its connection (Settings → Integrations).

### Added

- **First steps** on the Home page for admins: add services, connect a monitoring source, add machines, connect Docker, choose the weather, make it yours. Each step ticks itself from the configuration and opens the right place; the card can be closed (Settings → Help shows it again) and disappears once everything is done. Visitors of a dashboard not set up yet get one welcome card with a log-in button.

- **Phone and tablet order.** Each page has its own order for phones and tablets (`page.mobile`), separate from the desktop layout, which never changes. In edit mode on a phone or tablet, the page shows as a list: each widget moves with its handle (dragged within the list) or its arrows, can go to the top, and can be hidden on phones and tablets; "Automatic order" goes back to the default. Until an order is chosen, pages read column by column, as they are built on desktop (a wide widget with nothing beside it ends the columns above it).
- **Tablets** (700 to 1,000 px of page width) show two columns in that order, each widget going into the shorter one.

- Settings → **Media** replaces Wallpaper and keeps it, and adds the logo and icon library: import, where each file is used (services, secondary links, header), copy its address, delete (with a warning when still in use), filter the unused ones.
- Settings → **Tasks and backups**: the background tasks (machine readings, service pings, 24 h history save, backups) with their state, last run and rhythm. Machine readings (dashboard open / nobody watching) and pings can be slowed down or sped up. Backups of the whole data folder as a `.tar.gz` (same layout as `npm run data:backup`, restorable with `npm run data:restore`): back up now, automatic daily or weekly backups keeping the last 3 to 30 (manual ones are never removed), download and delete. Admins only; off in the public demo.
- Settings → **Help**: the documentation by topic in the interface language, and where to report a problem.
- Device and metric widgets: a **Danger alerts** switch turns every threshold off (they are kept for when it is turned back on).
- Docker container list: in edit mode, choose how many containers show before it scrolls (default 7, 4 to 16, or all).
- Service categories get a settings button in edit mode (pings shown on all layouts, list layouts only or none; address or ping and latency under the name).

- In edit mode, a widget title is renamed by clicking it (Enter or leaving the field saves, Escape cancels, empty brings the default name back); the title is kept with the page.
- The Docker hosts widget has a button, in edit mode, that opens the Docker section of the Integrations page to set up its hosts.

- Every page (Home, Docker, Networks, Widgets and your own pages) is now a free grid of widgets. Official pages remain ready to use and can be rearranged, duplicated, restored or deleted like any other page.
- New interface **Calme** (quiet tinted neutrals, one sparing accent, Geist Mono, hairline cards, calmer titles, buttons, fields and dialogs), applied as a separate layer (`src/app/design-calme.css`). It replaces the previous look entirely: the **Classic** style, its components and its CSS are removed (an older `designStyle` setting is simply ignored). The historical default radius, card opacity and font count as not customised; values you chose still apply, as do all themes. Widgets get their Calme version one by one (clock, then weather: same locations, styles and refresh; new line icons with quiet animations, a discreet scene following the sky and the time of day at the location — day, night with stars, dawn, dusk, clouds, rain, snow, storm, fog — and a layout that drops secondary parts in narrow blocks instead of overflowing; motion stops when the system asks for reduced motion). In edit mode, widget controls appear on hover and no longer cover Calme widget titles; entering or leaving edit mode re-places widgets in the same frame (heights are measured before the browser paints), so they never overlap during the switch. Service categories take the Calme title style and, unless a position was chosen, show their title above the card; service rows and pings are unchanged. The weather scene stays at the top of its card and fades out. The devices widget uses the Calme container (title above, thin flat gauges) with all its settings, styles and reordering unchanged. The calendar has a Calme version (quiet month grid, today in accent, a dot on days with events, upcoming events beside the grid from 520 px wide, event titles in the days from 760 px); days and events open the same dialogs. The overview widget shows four quiet figures. The Docker, network, Tailscale and port widgets get a shared Calme shell (title above, flat block, no coloured title icon), and Docker lists, tabs, stats and logs are calmer (status shown by the dot, selection without glow). Second Calme pass: services in bento and logo layouts have a single level (no frame around each tile, a quiet surface on hover); the weather card drops the sky label (kept as the icon tooltip); the clock is a large light time with a hairline filling as the day goes by (its clock styles still apply); the overview shows the number of services with a bar split by category. The latency graph, Docker containers (short uptime, start/stop on hover, same host choice, pagination and automatic scrolling), Docker actions, Tailscale (online devices first), the ports widget (the signature line still toggles hidden categories for admins), the Network page tools and the Docker counters get their own Calme versions. Settings in the Calme style, following the D-Settings mock-up:
  - Navigation:
    - a short text navigation (Personalisation: Appearance, Wallpaper, Header, Mobile, Tabs and dock; Dashboard: Pages, Widgets; System: Users and access, Developer);
    - a search field that also finds each widget's options;
    - one "Widgets" hub listing every widget with the pages where it is placed.
  - Each section has a breadcrumb, a large title and one short line.
  - Explanations moved into small ⓘ tooltips, and the demo notice is a small tag.
  - Every section, and each widget's options, is rebuilt as a few airy blocks with one line per setting: segmented choices, sliders with their value, plain switches, and ordered lists with arrows for the header elements and the dock tabs.
  - New accent colour setting (six swatches or the theme's own).
  - Existing section links still work, the phone view keeps its menu then section drill-down.
  - Users and access: the user list and a simple editor, with the role as a two-way choice and allowed tabs and widgets as chips.
- Calme dialogs:
  - calmer titles and labels;
  - demo notices as quiet text;
  - buttons at their natural width, grouped on the right, with the delete action apart;
  - lists as hairline rows;
  - a plain left-aligned confirmation;
  - a lighter widget library.
- Fixes:
  - drop-down lists stayed transparent: a low card opacity, then the rule that flattens nested boxes, made them see-through. They are now opaque and open upward when there is no room below. Header menus are opaque too;
  - ⓘ tooltips are no longer cut by scroll areas;
  - text buttons keep their icon beside the label.
- Appearance has two new options:
  - Outlines: remove the thin border around widgets, cards and dialogs;
  - Background blur: a slider that frosts what shows through translucent surfaces when there is a wallpaper.
- The theme and icon gallery opens inside the settings (the navigation stays): quiet theme thumbnails with search and dark/light filter, and icon styles shown as a row of samples.
- The network map dialogs (node, group, link, automatic generation) are rebuilt on a shared Calme dialog frame (`CalmeDialog`), with segmented choices for the category, direction and attachment points, a check list for group members, and explanations in ⓘ tooltips.
- The service, category, device, Docker action, Docker host, new event and event dialogs use the same Calme dialog frame:
  - fields one under the other, with their explanations in ⓘ;
  - segmented choices (action type, connection);
  - check lists for target containers;
  - expandable rows for the services of a category;
  - a footer with the delete action apart.
- Widgets can be resized from all around: sides change the width, top and bottom the height (a minimum the block stretches to; the content can still make it taller, and dragging back below the natural height returns to automatic), and corners both, with matching cursors.
- The clock and the overview drop their gauges. The Docker container list gets its light outline back, and the Docker containers widget has more room between rows.
- The latency graph is smoother, with a line fading in from the left, the average as a faint dashed line and a live dot. Average, range, jitter and quality became an option of the widget (Settings → Widgets → Network graph), off by default.
- The edit bar at the bottom of the page is a calm translucent pill with ghost buttons.
- Fixes:
  - edit controls no longer stay visible after closing a dialog opened from them;
  - the background blur now works (the finished entry animation kept widgets isolated from the page).
- Calme harmonisation:
  - one surface for every block: widgets, categories, the Docker detail, logs and container list, the network map, header controls and the edit bar. The same colour, card opacity, blur and outlines apply everywhere, and what sits inside a surface is transparent;
  - with outlines off, inner elements (stats, ports, hosts, map nodes and groups, choices, fields) get a very light fill instead of a border;
  - other themes stay translucent: they are no longer mixed with the opaque page colour.
- Resizing works from all around (sides, top, bottom, corners) but changes the width only; the height follows the content again.
- Categories can take any width (2 to 24 columns) to line up with their neighbours.
- Dragging a widget drops it exactly where it is released, even on a quick flick. GridStack measured the grab offset from the first move and refused large jumps; the drop is now computed from the pointer and the grab point, and neighbours are pushed down.
- Services: bigger logos in lists. In the grid with names, the tile is the logo background with the logo and the name inside.
- Performance:
  - entering or leaving edit mode takes about 50 ms instead of about 200 ms (grid moves applied in one batch);
  - pings no longer restart when an unrelated setting is saved, and pause while the tab is in the background;
  - the latency graph and the clock do no work on hidden pages;
  - a page is shown sooner after its widgets are measured.
- Services: logos in lists sit on a light translucent tile without outline. The four grid layouts (with names, and large, medium and small logos) share the category width in as many columns as fit, without the heavy tile background.
- The header search field and buttons line up exactly with the outer edges of the widgets. Edit controls sit flush in the widget's top-right corner, on its title row.
- With a background blur, blocks no longer fade in, so the blur is there at once on page changes (a fading block cannot blur what is behind it).
- Themes under Calme:
  - cards are fully opaque at 100 % card opacity, in the theme's own card colour. Before, they were half-transparent and, with the default opacity, fell back to the default theme's colour;
  - secondary tones that some themes do not define (secondary backgrounds, logo tiles, progress bars) are derived from the theme's text colour, which fixes the black active header button and dark controls;
  - sliders keep a visible track on light themes.
- Logo tiles are more visible, and logos are bigger in the grid layouts.
- The edit controls of a widget are a small solid pill again, flush in its corner.
- The resize arrow follows the edge: vertical on top and bottom, diagonal on corners. The resize still changes the width only.
- New **Settings → Integrations** page: every connection of the dashboard in one place, in the order a newcomer needs them. It starts with two steps (connect a monitoring source, then add your machines) ticked when done, then one block per category with the connections already set up (real logos, their state tested when the page opens, the machines using them) and the tiles to add one:
  - **machine monitoring**: Glances, Netdata, Beszel, Prometheus, Proxmox VE and Libre Hardware Monitor, each with its connections, the machines using them, a test and edit/remove;
  - **Docker containers**: the Docker/Podman engines;
  - **private network**: Tailscale or Headscale, in a dialog (the Tailscale widget settings now link there).
  A monitoring connection is saved once and shared: machines on the same Beszel, Prometheus or Proxmox server use one connection. Its test lists the server's machines, so they can be added at once when saving, and the device form picks the machine from that list instead of typing it. Single-machine sources (Glances, Netdata, LHM) can create their machine when the connection is saved.
- The device form no longer asks for addresses and credentials: it picks the source of its measures (with a link to manage the sources), and on a server the machine; with no source yet it explains the first step and links to the Integrations page. Existing devices are migrated on start (previous file kept as `config.pre-sources.json`); a device whose address cannot be read keeps its former connection. Connection addresses are no longer sent to non-admin users.
- Device widget defaults follow what the machines report: the Fleet shows the GPU by default as soon as one of its machines has one, and the widget dialog marks the measures none of the chosen machines reports ("not reported").
- In edit mode, the note beside a widget title ("2 / 4 online") keeps a gap before the widget's buttons.
- Widgets that cannot work yet show their first steps with direct links, in order: the machine widgets (connect a source, then add the machines), the Docker widgets (add an engine) and the Tailscale widget (connect Tailscale or Headscale). Visitors are told an administrator sets this up.
- Device widgets are set up in a real dialog (✎ in edit mode) instead of a drop-down menu; Docker Containers too (items per page, automatic scrolling). One model, shared by every device widget:
  - the machines to show (one for Device) and the measures to show: CPU, RAM, GPU, temperature (hottest part), load, network, disks and, for Device, the CPU + RAM history;
  - the display: figure, bar, ring or chart, the same for every measure or one per measure (a throughput is a figure or a chart);
  - a colour per measure, chosen in a small colour dialog: preset colours, favourites kept in the settings and shared by all widgets (`favoriteColors`), a free colour or its hex code, or back to the default;
  - a danger threshold per measure, with defaults (90 % for CPU, RAM, GPU and disks, 80 °C, a load of 1× per core, none for the network) and one danger colour for the widget: past its threshold a measure (bar, ring, figure, line of the Fleet) takes that colour, and charts show the threshold dashed. Colours are only ever hex values.
  The layout follows the width by itself: Device groups rings and figures side by side, bars below and charts across, with rings and charts sized to the widget (rings now show as rings at every size), and resizes down to 3 columns. The Fleet lays each machine's measures beside its name, or under it when they do not fit.
- New one-measure widgets: **CPU**, **RAM**, **GPU**, **Temperatures**, **Load** and **Network**, a figure, bar or ring per machine or one chart with a line per machine and the danger threshold; **Storage** is now the disk version (every disk, the fullest first). The machines chart gains the same dialog (measure, style, height, machines, colour, threshold).
- Device widgets, third pass:
  - the machines chart leaves the library: the one-measure widgets drawn as charts cover it, and the machines charts already placed show as the one-measure widget of their measure, with their machines, style and height;
  - when a measure (or all of them) is drawn as a chart, its dialog offers the chart type (filled area, line, bars) and height (small, medium, large);
  - switching from one display per measure to one for all and back gives each measure its own display again (each keeps its own choice and chart options);
  - one-measure widgets give each machine its own colour (a distinct one by default on charts), and their dialog sets, for the whole widget, how RAM and disks are written (percentage, used size or free size) and the extra figures: CPU temperature and load, GPU temperature and video memory, upload, load averages and cores, the part a temperature comes from;
  - RAM and Storage show any of their share, used size, free size and total size (several can be ticked, only those are shown, a size is followed by the total: `210 Go / 500 Go`); by default the share and the total;
  - the 1 h / 24 h switch and the default period only appear where something is drawn as a chart;
  - in the settings dialogs, each machine has a button to its own settings (the changes made in the dialog are kept);
  - rings are centred in their cell, the name of a machine or disk sits under the ring (short names like CPU stay inside), and long texts are shortened.
- Very narrow blocks no longer force a minimum width on container and action lists.
- Drop-down lists are drawn above the page, positioned on their field: dialogs and scroll areas can no longer cut them (the monitoring API list of the device dialog was hidden at the top). They open downward, or upward when there is more room, never taller than the room they have.
- Dropping a widget just under another no longer swaps them: when the dropped widget's top edge lands in the lower half of the one above, it settles right below it; in the upper half, it takes its place as before. The drop is decided from the layout as it was when the drag started.
- New device widgets, drawn with a shared Calme chart kit (`src/components/charts`: smooth time chart with a gradient, live dot, dashed cursor and a tooltip that stays inside its block; thin rings; stretchable sparklines; usage bars). One colour per kind of measurement everywhere (CPU accent, RAM violet, disk amber, GPU green) and an orange alert tone only for parts at 80 °C or more and disks at 90 % or more:
  - **Device**: one machine in detail. Wide, it shows CPU and RAM rings, temperature, load against the core count, received and sent throughput, GPU, CPU + RAM over 1 h or 24 h with exact values under the pointer, and disks with free space. Below 440 px it shows one line per measurement with its curve, a network and load line, and the disks;
  - **Machines chart**: CPU, RAM, GPU, temperature or network for several machines, one line each, all values in the tooltip;
  - **Storage**: every disk of every machine, the fullest first, with free space and the total in the title;
  - under Calme, the **Devices** widget becomes the **Fleet**: one line per machine with state, CPU and RAM bars, the CPU trend of the last hour (from 520 px) and the hottest temperature (from 400 px); below 300 px the name sits above the bars. Offline machines are dimmed and its choice of devices is kept. It now resizes up to the full width.
  Widgets showing the same machine share one reader, which polls every 10 s only while one of them is visible, and each widget's options (machine, measure, machines, default period) sit in its edit-mode menu. The 1 h / 24 h switch sits inside the block, so it stays reachable when widget titles are hidden.
- Devices now have a server-side history: every poll for the last hour and one averaged point with its peak per minute for 24 hours, saved to `data/metrics-history.json` so a restart keeps the day. Monitoring starts with the server and keeps polling once a minute when nobody is watching (every 10 s while a dashboard is open), so charts can open already filled. `GET /api/devices/<id>/history?range=1h|24h&since=<ms>` returns the current reading, the new vitals and the series; the demo computes repeatable moving curves.
- Device integrations report vitals besides usage gauges: uptime, load average, CPU count and network throughput (physical interfaces only) for Glances, Netdata, Prometheus (queries now sent together), Beszel (total bandwidth), Proxmox (uptime and load of a node; throughput of a guest from its counters) and Libre Hardware Monitor (adapter throughput).
- Appearance → Soft edges (0–20 px): widgets and blocks fade softly into the page instead of ending on a sharp edge, header controls included (half as wide); the outline gives way while it is on and the content is untouched.
- Network map rebuilt:
  - the historical structure is kept, with room to breathe: infrastructure, machines and network services in a left column (one card per row), a wide corridor, then the application groups on aligned rows (two cards per row); cards widen or narrow a little so the applications keep their columns;
  - links are bundled by source: the links of a machine leave from one point, share a trunk down the corridor and branch off into the side of each group, while other sources keep to their own lanes; two elements facing each other over a free gap are joined by a straight line (without arrowheads between close neighbours); for other links, a single search tries every sensible pair of sides at once and keeps the cheapest path (length, bends, crossing other lanes), around every card, group title and layer heading, always leaving and entering a card straight from its side; attachment sides chosen in the link dialog are kept when they cost about the same, and otherwise replaced rather than drawing a line through the cards (sides saved for an older layout no longer force loops);
  - port lists are no longer written along links (automatic generation stops adding them): each card shows its full address with the port (the linked service's local address, or its IP and first port) and, outside edit mode, opens it; other link labels take a free spot along their link, or show while the link is lit;
  - the layers are told apart by a coloured dot on their heading and a tinted tile behind each node's icon (no more coloured edge on one side);
  - the mouse wheel keeps scrolling the page over the map;
  - hovering a node lights the links it sends (and two-way links; the links it receives only when it sends none) and dims the rest; linked groups light up with their cards; search dims non-matching nodes;
  - in edit mode, a node, a group or a link opens its dialog, and the small handle of a node draws a new link onto another node or group;
  - the map fills the width of its block and never shrinks below a readable size: a wider map is panned sideways by dragging the background, or zoomed with the buttons;
  - narrow blocks and phones open on a list view (one section per layer, each node with its links), with the map one tap away;
  - about 1,800 lines of the previous routing are gone, with no new dependency; layout tests check that cards and groups never overlap, applications stay right of the network layers, links end on their targets and never cross a card, and 240 random maps (widths, card sizes, fixed sides, labels) are checked for lines through cards, U-turns, hidden arrows and entries from inside; a 70-node map is laid out in about 130 ms (a 60-node homelab map in about 50 ms). Under Calme, cards of the other themes are blended with the page background so they stand out less.
- Service pings reach HTTPS services with a self-signed certificate (Proxmox, NAS interfaces…): the ping retries without the certificate check (also when an http:// address redirects to such an HTTPS address), since it sends no credentials, and shows “OK · self-signed certificate”. Refused connections are reported consistently by both ping routes.
- Docker hosts can be a Portainer environment (relayed Docker API, API key) or a Dockhand environment (its API translated to Docker's); their keys are encrypted on disk, masked for admins and never sent to other users.
- The Security settings list the widgets that can be granted from the widget definitions, and pages created by admins from the pages themselves (the removed custom-tabs endpoint is no longer called).
- New monitoring integrations: Netdata, Beszel (one device per Beszel system) and Prometheus with node_exporter (one device per `instance`); Headscale can feed the Tailscale widget (the connection saved last is used). Docker hosts can also be reached through a Unix socket mounted into the container (Docker or Podman) or over HTTPS. Any HTTPS device or Docker host can accept a self-signed certificate (Proxmox's default), with a clear message when a certificate is refused. `npm run fake:integrations` now also serves Netdata, Beszel, Prometheus, Headscale, Docker (TCP and socket) and a self-signed HTTPS case.
- Each widget type now lives in `src/widgets/<type>/` (`definition.ts` for name, access and sizes; `view.tsx` for the display); the widget catalogue, sizes table and two render switches are replaced by these files.
- Tailscale credentials are now a saved connection in `config.integrations` (secrets encrypted on disk, masked for admins, never sent to other users) instead of `settings`; existing configurations are migrated automatically and the previous file is kept as `config.pre-integrations.json`. The Tailscale settings form is drawn from its integration description. `npm run fake:integrations` starts local fake Glances and Libre Hardware Monitor servers (plus error cases) to try integrations without installing them.
- Device monitoring integrations (Glances, Proxmox VE, Libre Hardware Monitor) now live in `src/integrations/`: each one declares its form fields and endpoint in a manifest and reads its API in a collector that returns structured metrics. The device form, request validation, configuration API and background polling all read one registry, so adding a monitoring source no longer means editing them. The devices route now answers with these metrics and the Devices widget formats them itself (units in the interface language, colours by metric type) instead of re-reading display strings; devices without an integration keep their hand-written stats. Saved "visible stats" selections keep working.
- Edit mode works the same on every page: press anywhere on a widget and drop it anywhere on the 24-column grid, horizontally and vertically; widgets in the way move aside with an animation, and empty space is kept. Drag either side or any corner (a small triangle marks the bottom-right one) to change the width: it jumps between the formats of the widget (for example 3, 4, 6 or 8 columns for the clock, 12 to 24 for the topology), and formats narrower than the widget's minimum usable width at the current screen width are skipped, so a widget is never left in a width its content does not support; widgets in the way move down while resizing and come back if it shrinks again. The height always fits the content, with no inner scrollbar, including while resizing. On the first visit of a page the grid appears once its widgets are measured, without widgets jumping into place. Vertical gaps are kept when heights change: titles shown in edit mode push the widgets below down, and leaving edit mode brings them back without leaving space. Each widget shows its controls (its own buttons, configure, remove) in its top-right corner while editing; hidden widgets can be shown again from the library. A searchable library adds widgets at the first free spot, and changes support undo/redo (Ctrl+Z / Ctrl+Shift+Z) with an explicit Save or Cancel. Below 700 px the page becomes one read-only column where heights follow the content.
- Service categories, the Docker page blocks (hosts, counters, container list, explorer) and the network tools and topology are now widgets that can be placed on any page. Docker widgets on the same page stay linked to the same host and container.
- Settings → Pages creates a page, either blank or as a copy of an official page.

### Changed

- **Secret mode is respected everywhere:** the widget library only offers secret categories while they are revealed (tagged "secret"), and the Overview counts and the Ports list leave secret services out when hidden.
- **The dashboard signature is the page footer:** "NasDash — Private dashboard" sits centred under the last widgets (at the bottom of the screen on short pages) on every page, and toggles the secret categories for admins. The Ports widget no longer carries it, and it hides itself when there is no port to list.
- **A richer public demo:**
  - five machines on four sources (NAS, Proxmox host, Raspberry Pi, gaming PC whose GPU crosses its danger threshold, cloud VPS);
  - 32 services in five categories, one of them offline, each with its container and its node on the network map;
  - a month of calendar events;
  - a Machines page showing the device and metric widgets;
  - "Try a theme" in the introduction.

  The first steps card is not shown in the demo, and narrow calendars keep their event titles readable.

- Edit mode on phones and tablets has two views: **Widgets** (the widgets with their usual controls: rename, settings, remove, their own buttons) and **Order** (the list that sets the phone order and what is hidden on phones and tablets, without touching the desktop layout). Controls sit on their own row above each widget so titles stay whole. The mobile menu stays above the widget controls in edit mode.
- The header lines up with the widgets on phones too (it was 8 px narrower on each side).
- Phone settings: a lone switch stays on its label's line and sliders take the full width.

- On phones, settings take the whole screen and dialogs rise from the bottom as sheets; buttons in dialogs keep a 40 px touch height. The mobile menu's Edit button now closes the menu.

- Settings → Tasks and backups is laid out like the Integrations page: one row per task (name with ⓘ, state, last run and result, rhythm), a backup plan card (automatic schedule, number kept, next backup), the saved backups, and a restore box in three steps. A task where some machines or services did not answer shows "Partial" (orange) instead of "Problem", which is kept for a task that failed.

- Themes no longer tint the secondary text (some made it teal, purple, cyan or green): it is always the theme's text colour blended into its background; accent and hover states keep the theme.
- The Docker hosts widget uses the Calme widget shell: its title follows "hide titles" and can be renamed, and hosts are neutral chips (only the chosen one takes the accent).
- The secondary link of a service shows as a small opaque pill: its icon, what it is, where it goes (hidden in privacy mode) and an exit arrow.
- The public demo no longer polls its fictional machines on the server.

- Appearance → no outlines now also removes the borders of the header buttons and search (a more specific header rule kept them).

- While a widget is dragged, the slot shows exactly where it will land, even after a quick move across other widgets, and the other widgets stay where the drop will leave them. A widget can also be dragged by its title again.
- Fields, the chosen Docker host and the network map cards use the same recessed background as the Docker logs and stats instead of near-black.
- Multi-platform Docker images build the app once on the machine's own platform instead of under arm64 emulation (the image publish goes from about 11 to about 5 minutes); the release check also builds and starts the arm64 image.

- The interface fonts (Outfit, Space Grotesk, Syne, Righteous, Montserrat, Geist, Geist Mono) ship with the source in `src/app/fonts` (OFL, see `LICENSES.txt`): builds no longer download them from Google Fonts, which made Docker and Vercel builds fail intermittently.

- The Docker container list scrolls inside again after about seven containers, instead of stretching the page (guarded by an end-to-end check).
- With background blur, the ping marks of services in list layouts stay sharp.
- In the Docker explorer, container stats and logs sit on a darker background so they stand out.
- Header buttons and search follow the corner setting like the cards.

- Page layouts are stored in `pages.json` in the data directory, created automatically from the existing configuration on first start. `config.json`, `services.json` and `custom_tabs.json` are not modified, so the previous version still runs on the same data. Earlier development formats of `pages.json` are converted once, and the original is kept as `pages.v1.json`, `pages.v2.json`, `pages.v3.json` or `pages.v4.json`. Spacer widgets are no longer needed and are removed from converted pages. Deleting a page or restoring an official one keeps the prior pages in `pages.previous.json`. An edit made at the same time in another tab is detected and never silently overwritten.
- Widget settings no longer contain on/off switches or panel positions: a widget appears where it is placed, and each settings screen shows the pages that use it. Home-only options moved to Settings → Services, network map options to Settings → Network topology.
- The custom tab row/column builder and its `/api/custom-tabs` endpoint are replaced by pages and `/api/pages`.

- Treat `.env` as an optional advanced override while preserving generated first-start credentials when it is absent.
- Let Docker Compose derive stack and container names, avoiding fixed global names and allowing multiple installations to coexist.
- Keep every copy-ready Compose example on `./data`. A named volume is an optional new-install alternative, not the default: switching an existing folder install to `nasdash-data` leaves the real files unused.
- Refresh README product screenshots from the isolated English public demo, with the intro dialog closed and additional views of Docker, networks, widgets, settings, theme variants, layout options, and mobile.

### Security

- Moving a saved connection (monitoring source, Headscale) to another address now asks for its password or key again, so a stored secret is never sent to an address it was not given for; the connection test follows the same rule, and a device still using its own connection drops its stored token when its address changes.
- Proxmox node names are encoded in API paths, and VM ids and types are checked, so a machine can only read its own node or guest.
- Users other than admins no longer receive the address and account of devices that still use their own connection (only its type).
- Update Next.js to `16.3.4` and pin patched Vitest/js-yaml so the protected dependency audit can pass.

## [0.1.4] - 2026-09-08

### Changed

- Keep the default Compose file literal and copy-ready: it now names the published GHCR image directly and relies on NasDash's persisted first-start credential generation instead of optional interpolation variables.

## [0.1.3] - 2026-09-08

### Changed

- Simplify the default Compose files to the settings NasDash actually needs, while preserving the established Docker host port `2504`, persistence and restricted Docker socket proxy.
- Use matching port `2505` on both sides of the isolated public-demo proxy mapping; the production application remains on `2504:2504`.

## [0.1.2] - 2026-09-08

### Changed

- Compose now pulls the published image and uses Docker's standard all-interface port mapping by default. Use `127.0.0.1:2504:2504` for localhost-only publication; source builds use the explicit build override.
- No configuration or persistent-data migration is required; operators recreating an existing container should review the new LAN-reachable port default.

## [0.1.1] - 2026-09-06

### Security

- Restrict service ping requests to administrator-configured targets instead of accepting arbitrary outbound destinations.
- Restore normal TLS certificate verification for Proxmox requests and document custom-CA trust through the runtime environment.
- Render custom CSS without an HTML injection sink and remove unsafe previews of untrusted logo URLs.

### Changed

- Add complete dependency auditing and a non-regression lint ceiling to the protected quality gates.

## [0.1.0] - 2026-09-06

### Added

- The first deliberately maintained NasDash release line.
- A self-hosted homelab cockpit for services, hosts, Docker, network topology, widgets, tabs and theming.
- A consistent repository, quality, security, and release foundation.
- A maintained English, French, Spanish, and German interface with persisted language selection and locale-aware formatting.
- Versioned configuration and backup formats, atomic persistence, encrypted integration credentials and tested backup/restore tooling.
- Multi-architecture container images with health checks, SBOM, provenance and immutable commit-SHA rollback tags.

Earlier development remains available in Git history; this changelog does not invent releases that were never deliberately published.

[Unreleased]: https://github.com/lucas-lepajollec/nasdash/compare/v0.5.2...HEAD
[0.5.2]: https://github.com/lucas-lepajollec/nasdash/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/lucas-lepajollec/nasdash/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/lucas-lepajollec/nasdash/compare/v0.4.5...v0.5.0
[0.4.5]: https://github.com/lucas-lepajollec/nasdash/compare/v0.4.4...v0.4.5
[0.4.4]: https://github.com/lucas-lepajollec/nasdash/compare/v0.4.3...v0.4.4
[0.4.3]: https://github.com/lucas-lepajollec/nasdash/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/lucas-lepajollec/nasdash/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/lucas-lepajollec/nasdash/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/lucas-lepajollec/nasdash/compare/v0.3.10...v0.4.0
[0.3.10]: https://github.com/lucas-lepajollec/nasdash/compare/v0.3.9...v0.3.10
[0.3.9]: https://github.com/lucas-lepajollec/nasdash/compare/v0.3.8...v0.3.9
[0.3.8]: https://github.com/lucas-lepajollec/nasdash/compare/v0.3.7...v0.3.8
[0.3.7]: https://github.com/lucas-lepajollec/nasdash/compare/v0.3.6...v0.3.7
[0.3.6]: https://github.com/lucas-lepajollec/nasdash/compare/v0.3.5...v0.3.6
[0.3.5]: https://github.com/lucas-lepajollec/nasdash/compare/v0.3.4...v0.3.5
[0.3.4]: https://github.com/lucas-lepajollec/nasdash/compare/v0.3.3...v0.3.4
[0.3.3]: https://github.com/lucas-lepajollec/nasdash/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/lucas-lepajollec/nasdash/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/lucas-lepajollec/nasdash/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/lucas-lepajollec/nasdash/compare/v0.2.5...v0.3.0
[0.2.5]: https://github.com/lucas-lepajollec/nasdash/compare/v0.2.4...v0.2.5
[0.2.4]: https://github.com/lucas-lepajollec/nasdash/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/lucas-lepajollec/nasdash/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/lucas-lepajollec/nasdash/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/lucas-lepajollec/nasdash/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/lucas-lepajollec/nasdash/compare/v0.1.4...v0.2.0
[0.1.4]: https://github.com/lucas-lepajollec/nasdash/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/lucas-lepajollec/nasdash/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/lucas-lepajollec/nasdash/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/lucas-lepajollec/nasdash/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/lucas-lepajollec/nasdash/releases/tag/v0.1.0
