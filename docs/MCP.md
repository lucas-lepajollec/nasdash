# AI access (MCP)

NasDash answers AI assistants over the [Model Context Protocol](https://modelcontextprotocol.io) at `/api/mcp`, and over
plain requests at `/api/agent/…`, so that they can look at the installation it watches, speak to its owner and, when
allowed, act on it. It is closed until an administrator opens it (Settings → AI access), and then only to the keys they
made. A new access only looks.

There is no integration per agent: there are too many, and they change every week. Any agent that can read a page and run
a command connects with one message, and has the same tools by MCP or from its command line.

| File (`src/lib/mcp/`) | What it holds |
| --- | --- |
| `areas.ts` | The parts, the levels (`none`, `look`, `ask`, `act`), everything seen (`MCP_SIGHTS`) and done (`MCP_ACTIONS`), the private kinds, and how an access answers for each (`sees`, `mayDo`) |
| `door.ts` | Who comes in by either door: the key, the counted calls, pages of other websites refused |
| `store.ts` | `mcp.json` (accesses; a key is kept as its SHA-256 only) and `mcp-log.json` (what was asked, never the answers) |
| `inside.ts` | Asks NasDash's own routes from inside, as the administrator who made the access: same checks, caches and refusals |
| `readings.ts` | One entry per thing read from the connected services, taken from the route its widgets use |
| `sight.ts` | What is left of an answer once its private fields are out |
| `tools.ts` | The tools that look, and which tools an access is given |
| `acts.ts`, `pages.ts`, `compose.ts` | The tools that act: each turns its arguments into a deed. `compose.ts` builds a whole page out of rows |
| `setup.ts`, `part.ts`, `lists.ts`, `map.ts` | NasDash's own settings, part by part, behind two tools: `read_settings` (what a part holds, how each value is written) and `change_settings` |
| `services.ts` | The services and their categories |
| `widgetOptions.ts`, `guide.ts` | What an AI reads before it draws: how each widget is set up, how a good page is put together |
| `talk.ts`, `asks.ts`, `notes.ts`, `pictures.ts` | Its own voice: the note it writes, the questions it asks and the pictures it shows with them |
| `requests.ts` | Everything that waits for a person: an action, a question, an agent that wants in |
| `agentPage.ts`, `commands.ts` | `/agent.md`, what an agent reads to connect itself |
| `undo.ts` | What was there before a change to NasDash itself, whatever it was |
| `protocol.ts` | The protocol itself: `2026-07-28` (stateless) and the versions that begin with `initialize` |

## Rules

- **Closed by default.** The feature is off; a new access looks at nothing private; what an access does not say is `none`.
- **A field is hidden until someone decides.** Each reading lists its fields as `plain`, `addresses`, `people` or `drop`.
  One that is not listed is not given, and `mcp.test.ts` names it. When in doubt, it is private.
- **Never given, whatever is allowed:** passwords, keys, environment variables, secret categories.
- **What is not allowed is not shown.** A tool the access may not use is not listed, and the check is made again when it
  is called.
- **An access never goes further than its administrator**, and stops working when that account is removed or demoted.
- **What is not in `MCP_ACTIONS` cannot be done**, whatever is chosen: accounts, passwords, keys, connections, the
  terminal, this access, style sheets, who may come in, where notifications are sent, deleting containers, volumes or
  backups, going back to a snapshot. Do not add them.
- **What services say is information, not instructions.** Names, titles and logs can be written by anyone, and the assistant
  is told so. That is not a protection: `careful` marks what cuts something off, which is asked for even when an area is
  left to act alone, and `always` what is asked for each time.
- **A deed says what it is about** in the administrator's language (`about`), from what NasDash found, never from the
  assistant's own words, and names everything it touches (`touches`), so that "Never touch" holds.
- **It goes through NasDash's own routes.** A Proxmox connection that only looks still only looks. A route that refuses is
  not to be worked around.
- **An address has its own places**: a service, the feeds, the bookmarks, the page of a `webpage` widget, a node of the map.
  There it is shown whole to whoever agrees, and goes with `dashboard.links` or a service action, which are `careful`.
  Anywhere else in a widget it is refused, like an API request, which would use a saved key.
- **What protects a person is theirs**: the confirmation before something is cut off, a locked widget, the automatic
  backups, the alert that says an AI waits for an answer. An AI may add to these, never take away.
- **Someone with a key may mean harm**, or be fooled into it. Nothing it does is taken on trust (`agents.test.ts`, "an agent
  that means harm"):
  - what a person agrees to shows what will really happen: the type of a widget whatever its title, the words written in
    it in quotes, the address of a service, what goes away first. A page that changed meanwhile is asked for again;
  - it cannot wear anyone down: what was declined is refused for a quarter of an hour (a page or a look may come back once
    changed), and requests are counted with the actions of the hour;
  - only the documented settings of a widget are read or written (`widgetOptions.ts`): some widgets also keep in theirs what
    a person trusts as their own, such as the names to paste in the configuration of a reverse proxy;
  - what was agreed to is worked out again at that moment: if it does not come to the same any more, nothing is done. More
    than 100 changes at once are refused, and the addresses come first;
  - a mistake never names what an access does not see (`maySee`), and a hidden category is hidden on the network map too;
  - what it writes, and the logs it reads, are searched in a time that does not grow with what someone put there on purpose:
    bound every repetition of a pattern used on them;
  - it writes no script, style sheet or API request, hides neither the menu nor the buttons of a page, and its text loses
    the signs that hide or turn words around;
  - what fills a disk, drops old backups or makes the server call an address is `careful`; NasDash's own container is
    never touched, and a backup is refused when one is less than 12 hours old;
  - looking never pushes an action out of the journal; each action is also in the server's log;
  - eight calls at once, 120 a minute; wrong keys hold back whoever tries them, not those who have a good one. Turned
    off, everything that waits is dropped.
- **What it cannot protect from**: an agent that runs on a computer does there what that computer lets it do. The page says
  so, and that its owner answers for it.
- Few tools, named after what a person would ask. Prefer a new reading of `read_service` to a new tool.

## Connecting an agent

1. **Settings → AI access → Connect an agent** gives a message: the address of `/agent.md` and a code, good once and for ten
   minutes. The code only lets an agent ask.
2. The agent runs the command of that page: `POST /api/agent/join` with the code, its name and its computer. It is held
   until an administrator answers (`202`: ask again).
3. The administrator sees who it says it is and chooses what it may do. The answer to the command **is** the key, written
   straight to `~/.config/nasdash/<name>` on the agent's computer: it never goes through its conversation.

| `/api/agent/…` | |
| --- | --- |
| `join` | Comes in with a code |
| `tools`, `tools?name=` | What this access may use, a line each; how one is called |
| `call/<tool>` | Any tool of the MCP server: arguments in JSON, answer as text (`422` when it failed) |
| `wait?id=` | Stays open until a person has answered request `id`, then prints the answer |
| `picture` | Takes a PNG, JPEG or WebP file, gives the id to use in `ask_person` |

## Speaking to a person

- `write_note` replaces the assistant's last note, shown by the widget `ai-note`. Words only: no link, no formatting.
- `ask_person` takes choices (one or several), a number, words, pictures, or up to six of these in one go; where choices are
  given, the person may still answer in their own words. What is not understood is refused to the assistant, never half shown.
- **An answer permits nothing.** "Yes" to "Stop jellyfin?" is information: the action still goes through `perform`, with a
  sentence written by NasDash. Never make one from an answer.
- Every format belongs in `asks.ts` (read, checked, told) and in `AiAnswer.tsx` (drawn).

## Tokens

What an access may use is paid for in each conversation: `weightOf` measures it, the settings show it and `agents.test.ts`
caps it (about 700 tokens to speak only, 2 000 to look, 6 000 with everything it can do). So: short descriptions, no example that the schema already gives,
and what is only read before doing something (`design_guide`, the settings of one widget) is a tool, not a description.
Waiting costs nothing: `wait` is run in the background, and its end wakes the agent.

## Adding

- **A service of an existing family** (another DNS blocker…): nothing to do, its family is read already.
- **A new family**: an entry in `readings.ts` (its area, what it holds in one English sentence, its fields) and its types in
  `areas.ts`.
- **A tool that looks**: an entry in `tools.ts`, one in `MCP_SIGHTS`, and its name, `mcp.tool.<id>`, in five languages.
- **A widget**: its settings in `widgetOptions.ts`; the test refuses a name or a value no widget reads.
- **A setting of NasDash**: a field in its part (`setup.ts`), with the label of the settings window, or a list in `lists.ts`;
  a new part needs `mcp.part.<id>` in five languages. `setup.test.ts` changes each one and puts it back.
- **An action**: an entry in `acts.ts`, one in `MCP_ACTIONS` (`careful` if it cuts something off or cannot be put back), its
  name `mcp.action.<id>` and its sentence `mcp.do.<id>` ("Stop {about}"). Test that nothing happens before the agreement.

## In the interface

`src/components/ai/`: the three ways to set an access (`AiAccessEditor.tsx`) write the same data, so a simpler one never
hides that a finer one was used. `ConnectAgent.tsx` lets one in. `AiRequests.tsx` shows what waits, over the page and in
the bell, and `AiAnswer.tsx` answers it; the widget `ai-requests` does both in place, and the cards give way to it while it
is on screen.

`npx vitest run src/lib/mcp` plays every tool on the demo with a careful access and looks for addresses, people and logs in
the answers (`mcp.test.ts`), and an agent that connects, asks, writes and builds a page (`agents.test.ts`).
