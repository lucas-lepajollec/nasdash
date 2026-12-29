# Adding a widget, an integration or a notification

One page for the three things people add most, whoever (or whatever) writes them. Follow the list from top to
bottom; the last column says what fails when a line is forgotten. Finish with **Before you say it is done**.

## A widget

| # | Do | Where | Caught by |
| --- | --- | --- | --- |
| 1 | Describe it: type, group, `lucide:` icon, **every width** (`ALL_WIDTHS`), who may see it (`access`) | `src/widgets/<type>/definition.ts` | `widgets.test.ts` |
| 2 | Draw it inside `CalmeWidget` (or `KitWidget`, see below) | `src/widgets/<type>/view.tsx` | `widgets.test.ts` |
| 3 | List both | `src/widgets/definitions.ts`, `src/widgets/views.ts` | `widgets.test.ts` |
| 4 | Name and description, and every other text, in five languages: `node scripts/i18n-add.mjs texts.json` | `src/i18n/messages.ts` | `npm run check:i18n` |
| 5 | Offer it in the first-start guide, or say why not | `src/lib/welcome/guideFamilies.ts` | `guideFamilies.test.ts` |
| 6 | Show it on a demo page, with fictional data | `demo/fixtures/pages.json` | `demoFixtures.test.ts` |
| 7 | A permission that opens several widgets has a name: `access.permission.<id>` | `src/i18n/messages.ts` | `permissions.test.ts` |

What it looks like is not decided in the widget: take text roles, figures, rows, states, buttons and choices from
[DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) (`tokens.test.ts`, `Button.test.tsx` and `Choices.test.tsx` refuse hand-made
ones). No colour, size or corner is written by hand: the user's theme, and the look given to one widget, are nothing
but variables.

Its settings belong to the instance (`settings`, saved by `onUpdateSettings`): one line per setting, the default absent
from the saved data (`change({ stopped: on ? null : false })`), so a later default reaches everybody.

## An integration

Most services are read by one widget: use the kit. `npm run new:integration -- <id> --name "Name" --section <section>
--widget <type> --guide machines|docker|network` writes the manifest, the collector with its sample and test, the widget
and every line above. Then:

| # | Do | Caught by |
| --- | --- | --- |
| 1 | Read the service's own documentation or source, and write in the collector which routes, versions and date you checked | review |
| 2 | One real answer, private data removed, as the sample; the test reads it | `kit.test.ts` and yours |
| 3 | Secrets in secret fields only, sent as headers, never in an answer or a log | `kit.test.ts`, review |
| 4 | Bounded requests through `serviceJson` / `serviceBytes`; a part that is refused is left out, never guessed | your test |
| 5 | An action is an entry of `actions`: administrators only, and only on an id the integration listed itself | your test |
| 6 | `demo`: fictional names, documentation addresses (`192.0.2.0/24`, `example.com`), no request | `kit.test.ts` |
| 7 | A fake server, to try the whole path without the service | `scripts/fake-integrations.mjs` |

A connection the machines already use (Proxmox) is not asked twice: `monitoring: true` in `src/integrations/kit.ts`. When one widget of a page chooses the connection the others show, as the Docker hosts do, add `chosenOnPage: true` and give the widgets `follows` (`src/widgets/proxmox/ProxmoxKit.tsx`).
The rest is in [src/integrations/README.md](../src/integrations/README.md).

## A notification

| # | Do | Where | Caught by |
| --- | --- | --- | --- |
| 1 | The rule: group, level, on or off, its parameters with a few choices | `src/lib/notifications/rules.ts` | type check |
| 2 | What it reads, in a source with its rhythm: each thing with a stable `subject`; what could not be read goes in `unread`, never `active: false` | `src/lib/notifications/watch.ts` | your test |
| 3 | `notifications.rule.<id>`, `.event.<id>` and `.over.<id>` in five languages | `src/i18n/messages.ts` | `notifications.test.ts` |

Waiting, telling once, relapses, quiet hours, destinations and the settings page need nothing more.

## Before you say it is done

- Look at it narrow (3 columns), wide (24), on a phone, in a light theme, **under the pointer and in edit mode**.
- Look at it with nothing connected, while loading, and with its source stopped: the last data stays, greyed.
- `npm test`, `npm run lint`, `npm run check:i18n`, `npm run build`.
- `CHANGELOG.md` under `[Unreleased]`, `README.md` when it is worth a line, and the five languages of the documentation site before the release.
