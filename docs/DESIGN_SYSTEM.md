# Design system

How NasDash's interface is put together, one kind of element at a time. A new
widget, dialog or page takes everything from here and never sets its own values.

| Part | State | Where |
| --- | --- | --- |
| Text | done | `src/app/tokens.css`, checked by `src/app/tokens.test.ts` |
| Everything else | to do, in the order of [DESIGN_INVENTORY.md](DESIGN_INVENTORY.md) | |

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
