# Design system

How NasDash's interface is put together, one kind of element at a time. A new
widget, dialog or page takes everything from here and never sets its own values.

| Part | State | Where |
| --- | --- | --- |
| Text | done | `src/app/tokens.css`, checked by `src/app/tokens.test.ts` |
| Buttons, menu of actions | done | `src/components/ui/Button.tsx`, `src/app/buttons.css`, checked by `Button.test.tsx` |
| Tabs, choices, switches, boxes | done | `src/components/ui/Choices.tsx` and `Checks.tsx`, `src/app/choices.css`, checked by `Choices.test.tsx` |
| Numbers, states, rows, bars, chart keys, tiles, covers, tags, fields, messages, dialogs | done | `src/components/ui/Parts.tsx` and `SearchField.tsx`, `src/app/parts.css` |
| What stays one of a kind | list | [DESIGN_INVENTORY.md](DESIGN_INVENTORY.md) |

Principles: quiet surfaces, one accent used sparingly, hierarchy through colour
and weight before size, and the user's choices (theme, accent, font, corners,
opacity) always win.

## Text

Pick what the text **is**, not how big it should look:

```css
.ndw-example-name { font: var(--nd-type-body); color: var(--nd-text); }
```

A role sets font, size, weight and line height at once.

### Which role

| The text is… | Role | Colour |
| --- | --- | --- |
| **Titles** | | |
| the title of a settings page, a welcome screen or a full-width cover | `page-title` ¹ | text |
| the page's name at the top of a phone | `large-title` ¹ | text |
| the title of a dialog, or of an empty or error state | `dialog-title` ¹ | text |
| the name of the one thing a card is about (a machine, the film playing) | `part-title` | text |
| a widget's title, a category, a group of settings | `section` ² | muted |
| a small heading inside a widget, a table header, what a measure is (CPU, RAM) | `label` ² | dimmed |
| **Text** | | |
| a page in the header menu | `nav` | text or muted |
| a row's name, a setting's name, a field, a sentence | `body` | text |
| a name with its own icon or cover on a card, a selected row | `body-strong` | text |
| an explanation, a message, an empty list, a field's label, a value in a row | `note` | muted |
| the same, stressed (a service on its tile, a selected choice) | `note-strong` | text |
| the second line of a row: address, state, date, count | `detail` | dimmed |
| a small button, a tab, a stressed detail | `detail-strong` | muted |
| a chart's axis, a badge, a caption under a small figure | `micro`, `micro-strong` | dimmed |
| a row or a field on a phone | `touch` | text |
| **Figures** | | |
| the one number the widget is about, growing with its width | `display` ³ + `clamp()` | text |
| the main number of a widget that shows several things | `figure-l` ³ | text |
| numbers side by side, gauges | `figure-m` ³ | text |
| numbers in narrow cells | `figure-s` ³ | text |
| a number at the end or in the middle of a row (a price, a share) | `value` | text |
| **Code** | | |
| a command, a log, an address to copy, a file name | `code` | text or muted |
| a version, an address under a name | `code-small` | dimmed |

¹ with `letter-spacing: var(--nd-track-title)` · ² with `letter-spacing:
var(--nd-track-label); text-transform: uppercase` · ³ with `letter-spacing:
var(--nd-track-figure)`

Every figure, `value` included, also takes `font-variant-numeric: tabular-nums`
after `font` (which resets it), so a number that changes does not move. So do dates, times and counts that line up in a column.

A widget rarely needs more than four: its title (drawn by `CalmeWidget`), a
name, a detail, a figure.

### Colour

- `--nd-text`: what you came to read. Names and figures.
- `--nd-text-muted`: what you read when you need it. Explanations, controls.
- `--nd-text-dimmed`: what locates the rest. Labels, details, axes.
- `--nd-on-image`, `--nd-on-image-muted`, `--nd-on-image-dimmed`: the same three on a cover or a photo.
- Red, orange, yellow and green only carry a state. The accent marks a link, the current choice, or what is happening now.

### Rules

- Never write a size, a weight, a line height or a letter spacing by hand; `tokens.test.ts` fails when you do.
- A unit beside a figure (`%`, `ms`, `W`) is a `<small>` with `font-size: var(--nd-fs-unit); font-weight: 400; letter-spacing: 0`, dimmed.
- Stress with `-strong`, the colour, or both; never with a bigger size. Weights are 400 and 500.
- Upper case belongs to `section` and `label` only, and is set in CSS so screen readers read words. Everything else is written in sentence case.
- What sits inside a `section` or a `label` without being part of it resets both: `letter-spacing: 0; text-transform: none`.
- In a component without a class of its own, `style={{ font: 'var(--nd-type-note)' }}` works too, and `className="nd-type-label"` or `"nd-type-section"` for a small heading.
- Quotes are the exception: each style of the Quotes widget has a typeface of its own.
- Fonts: `--nd-font-ui` is the user's choice (Outfit, Geist Mono or another one), `--nd-font-figure` is for titles and figures, `--nd-font-code` for code. A role already picks the right one.

## Buttons

Never a raw `<button>`: a component of `src/components/ui/`, chosen for what the
button **does**.

```tsx
<Button variant="primary" busy={saving} onClick={save}>{t('Enregistrer')}</Button>
<Button size="s" onClick={add}><Plus />{t('Ajouter')}</Button>
<IconButton label={t('Fermer')} onClick={close}><X /></IconButton>
```

### With words: `<Button>`

| `variant` | For | Where it goes |
| --- | --- | --- |
| `primary` | the one thing this view is for: save, add, continue | last, on the right. One per dialog or widget |
| `secondary` (default), a grey ground without outline | another way out or a lesser action: cancel, test, refresh | before the primary one |
| `quiet` | an action in a bar that already has its own frame | editor bar, demo bar |
| `danger` | the last click before something is lost | confirmations only (`ConfirmModal`) |
| `danger-quiet` | starts taking something away, and asks first | alone on the left of a dialog |
| `link` | goes somewhere, or shows more | in a line of text, at the end of a title |

| `size` | Height | For |
| --- | --- | --- |
| `s` | 28 | inside a widget, a row, a small toolbar |
| `m` (default) | 36 | dialogs, settings, guide. 40 on phones |
| `l` | 40 | a page of its own: sign in |

### An icon alone: `<IconButton>`

`label` is required: screen readers say it, and it is the tooltip.

| `variant` | For |
| --- | --- |
| `plain` (default) | almost everywhere |
| `soft` | an action that must be seen at rest, at the end of a row |
| `surface` | the header: it follows the corners, opacity, blur and outlines of the widgets |
| `solid` | start and pause: white, dark in light themes |
| `on-image` | over a cover or a photo, whatever the theme |

| `size` | Side | For |
| --- | --- | --- |
| `xs` | 18 | in a line of text, or on the corner of a thumbnail |
| `s` (default) | 24 | inside a widget |
| `m` | 28 | dialogs, settings, rows with room |
| `l` | 36 | the header, beside a field |
| `xl` | 44 | phones |

`tone="danger"` turns red when pointed at (delete, stop, remove). `pressed` is
for a button that stays pressed. `round` is for players and corners of images.

### Also there

- `busy`: a spinner takes the place of the label or the icon, the width stays, a second press does nothing. No text such as "Saving…".
- `href`: the same look as a real link.
- `<FilePick>`: chooses files with any button.
- `<IconPickButton>`: shows the chosen icon and opens the icon window.
- `<Menu>`: a short list of actions opened by a button, drawn above the page.
- `<Popover>`: a few choices opened by a button, whose effect shows at once behind. `<ListTools>` (`src/components/widgets/content/ListView.tsx`) is the search of a long list with its order and filters.
- `<ConfirmModal tone="normal">`: when nothing is lost (start, update, approve). Red is for what takes something away.

### Rules

- Icons inside a button have no size: the button sets it.
- `className` on a button is for its place (margin, position, showing on hover), never for its look.
- What is written on the accent or on red takes `--nd-on-accent` or `--nd-on-danger`: dark or white depending on the tone, in every theme.
- A tab, a choice or a switch is not a button, even when it is pressed: see the next part. Rows and cards have parts of their own in the inventory.

## Tabs and choices

Never a hand-made `role="tab"`, `role="radio"`, switch or box: a component of
`src/components/ui/`, chosen for what is being chosen.

```tsx
<Tabs label={title} value={page} options={pages} onChange={setPage} />
<Segmented label={t('widgets.display')} value={style} options={styles} onChange={setStyle} />
<Switch label={t('widgets.author')} checked={author} onChange={setAuthor} />
```

### Which one

| What happens | Component |
| --- | --- |
| another content takes the same place; nothing is saved | `Tabs` |
| a setting takes one of two to five short values | `Segmented` |
| … one of many, or of a list with long names | the drop-down list (`CustomSelect`) |
| … one that is better seen than named: a theme, a wallpaper, a style | `Choices` |
| … one of a few that each need a sentence | `ChoiceList` |
| … one that needs a picture or an icon to be told apart, and a sentence | `OptionCard` with `radio` |
| … a colour | `Swatch` |
| something is on or off, at once | `Switch` |
| several things are ticked in a list, before saving | `CheckRow`, or `Checkbox` alone in a table or before a text |
| several short names are picked, or one of a list the user makes | `Chip`, in `Chips` |
| several things are picked that need a sentence each | `OptionCard` |
| one line of a list that also holds other controls | `Radio` |

### Sizes and variants

- `Tabs`: `m` when they split the whole widget, `s` for one part of it or for a list the user makes longer (feeds). `variant="surface"` only where there is no card behind, on the page itself; `end` holds what sits beside them. `count` for a number, never a bracket in the label.
- `Segmented`: `m` in dialogs and settings, `s` inside a widget. It is as wide as its words, at the end of the line of its name; when that does not fit it goes under it.
- `Choices`: `frame="picture"` fills the frame, `sample` (default) centres a sample on a quiet ground. `min` sets how many fit on a line. `follow={false}` when choosing closes the window.
- `Chip`: `pressed` for a choice; without it, a shortcut (the durations of the timer). `onRemove` adds the cross.
- `Switch`: `label` when a row already says what it does, or the words as children.

### Where the accent goes

The accent is the user's colour, and how far it goes is their choice too
(Appearance → Accent presence, `body[data-accent]`). Use the token of the
**place**, never `--nd-accent` for something chosen:

| | Tokens | discreet | balanced (default) | strong |
| --- | --- | --- | --- | --- |
| Main button, switches, ticked boxes, links, charts, underline of the current tab, ring around a chosen picture | `--nd-accent` | accent | accent | accent |
| A value chosen in a dialog or the settings, an entry of a list | `--nd-chosen`, `--nd-on-chosen` | grey | accent | accent |
| The same inside a widget (a period, a symbol) | the same, reset by `.nd-page-widget` | grey | grey | accent |
| Where you are: page of the settings, step of the guide, tabs of a page | `--nd-current`, `--nd-on-current` | grey | accent | accent |
| Play and pause of a content or a timer | `--nd-play`, `--nd-on-play` | white (dark in light themes) | white | accent |
| The field being typed in | `--nd-focus` | grey | grey | accent |

A row that is open beside its details (a container) takes `--nd-fill-strong`.

### Rules

- A group is one stop of the Tab key; arrows, Home and End move inside it. The components do it: nothing to add, except `onKeyDown={moveChoice}` on a `radiogroup` you lay out yourself (`OptionCard`, `Swatch`).
- Every group and every bare switch or box has a `label`.
- Navigation keeps its own drawing: header menu (four styles, chosen by the user), dock, settings list, page sheet and dots on phones.

## What a widget shows

| What | How | Never |
| --- | --- | --- |
| a number | `<Figures><Figure value unit label /></Figures>`: the number, and what it is **under** it | the label above, beside, or lines between numbers |
| numbers in a wide widget | together on the left, 150 px each at most (`Figures` does it) | spread over the whole width; a size or a total written apart from them |
| the one number the widget is about | `<Figure size="l">` | two of them side by side, unless they are a pair (download, upload) |
| fine, wrong, waiting | `<StatusDot state />`, **before** the name; at the end of the line when the row starts with a logo | an edge, an icon or a coloured background |
| a share of something | name on the left, detail and value on the right, a 4 px bar under them | a bar beside its name |
| the key of a chart or a ring | `<Legend items />` | dots (they are states) or dashes |
| a list | rows apart by their space, aligned with the rest of the widget; `--nd-fill` under the pointer | lines between rows |
| rows holding several measures, a table | lines (`--nd-line`) | |
| a small card in a widget, a dialog or the settings | a tile: `--nd-fill`, `--nd-tile-radius`, no outline | an outline, a shadow, a frame of its own colour |
| a cover, a photo | `--nd-cover-radius` | a radius by hand |
| a picture behind a title, a shelf | `--nd-tile-radius` | |
| a word in a box (a page, a port, "demo") | a tag, `ndc-tag` | upper case, a coloured word or ground |
| playing something | `IconButton variant="solid" round`, in a list as in the player | another colour per place |
| a choice of host, machine or client at the top of a widget | `<CustomSelect inline />`: the name and a chevron | a field, a ground, even under the pointer |
| a list that loops | its container goes 8 px past the text on both sides (`parts.css`, "Rows"), so the lit row is never cut | |
| a list that scrolls under a search field (containers, ports) | rows as wide as the field, their text under its icon; a fade where there is more | a scrollbar over the rows, a lit row wider than the field |
| anything that scrolls inside a widget | nothing to do: `src/lib/scrollHold.ts` stops a gesture at its end, and lets the page scroll after a pause | `overscroll-behavior: contain`, which keeps fingers prisoner of a list as wide as the phone |
| something to start or stop (a Docker action) | a tile: icon, name, state under it, and its control at the end (`Switch` when it goes both ways, a soft button otherwise) | a square of accent behind the icon |

The category reachability marks (tick and cross), the Overview (one number, the others on a line) and the framed tiles of Settings → Integrations are chosen exceptions.

Before a change is done, look at it **under the pointer and in edit mode** too, not only at rest.

## Empty, unreachable, waiting

A widget keeps its own shape first. What it says about what is missing takes one
or two lines inside it, aligned like its content: never a screen of its own, an
icon or centred text.

| | How |
| --- | --- |
| something you write (notes, to-do, countdown) | the widget as usual, with a quiet line where the text will be |
| a list with nothing in it | the widget as usual (its search, its figures), and `<WidgetState title />` where the rows would be |
| nothing connected yet | `<SetupGuide kind />`: what it will show, what to connect, a small button at the end of the line that opens the right settings |
| the source stops answering, its data is on screen | **the data stays**, without colour: `boxClass` and `offlineLine` of `useWidgetData` (a red dot and since when) |
| a machine that is off | its measures stay at their last values (kept by the server too), greyed; its dot turns red and its line says since when. Never answered: the same measures, with a dash |
| unreachable, and nothing was ever read | `<DataError />`: a red dot, the reason, "Try again" at the end of the line |
| loading for the first time | `<WidgetLoading rows />`: the outline of what comes, never a spinner alone |

A widget never disappears because it is empty. The icon of a widget in the library is a `lucide:` symbol in its definition, drawn by `<WidgetIcon type />`.

## Fields

- `.nd-input` for a field or a drop-down list, `<SearchField>` to find something: `--nd-fill`, no outline, a quiet line (`--nd-focus`) around it when typing. 36 high, 32 in a widget, 40 to 44 on phones.
- In a window (`CalmeDialog`) fields are hollows (`--nd-bg`) and the lesser buttons of its foot are outlines: nothing to add, `parts.css` does it.
- Only what sits on the page itself (the header's search) takes the surface of the widgets.

## Dialogs and settings

- One setting per line: its name on the left, what sets it on the right (`CalmeRow`, or `CalmeField` around a `Segmented` or a `CustomSelect`, which does it by itself). What needs the width (an address, a text) goes under its name.
- No lines in a dialog, space does it; the pages of the settings, which are long, keep them.
- Boxes to tick go on two columns from five.
- Groups inside a dialog take a `section` title.
- Nothing to show: one centred `note`, no frame.

## Themes and a widget's own look

A theme is a class on the body (`theme-<name>`) that sets the colours; Appearance sets corners, opacity, blur, outlines and accent on the body too. Two features build on that, and need nothing from a widget as long as it takes its colours from the variables:

- **Themes made by the user** (`src/lib/customThemes.ts`): ten colours are saved, `themeRule` works the rest out and writes the same class. Whether a theme is light comes from `isLightTheme`, never from `LIGHT_THEMES` alone.
- **A widget's own look** (`src/lib/pages/look.ts`, `src/app/widget-look.css`): the same variables on the widget's element. A value the body works out from another one (`--nd-tile-radius` from `--nd-card-radius`) is worked out again there: add it when you add such a variable to the body.

So: no colour written by hand, no corner written by hand, and the ground of a widget is `--ndc-surface`. A surface that is none of the ones listed in `widget-look.css` must be added there, or it will ignore the look given to its widget.
