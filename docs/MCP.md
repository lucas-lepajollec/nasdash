# AI access (MCP)

NasDash answers AI assistants over the [Model Context Protocol](https://modelcontextprotocol.io) at `/api/mcp`, so that
they can look at the installation it watches and, when allowed, act on it. It is closed until an administrator opens it
(Settings → AI access), and then only to the keys they made. A new access only looks.

| File (`src/lib/mcp/`) | What it holds |
| --- | --- |
| `areas.ts` | The parts, the levels (`none`, `look`, `ask`, `act`), everything seen (`MCP_SIGHTS`) and done (`MCP_ACTIONS`), the private kinds, and how an access answers for each (`sees`, `mayDo`) |
| `store.ts` | `mcp.json` (accesses; a key is kept as its SHA-256 only) and `mcp-log.json` (what was asked, never the answers) |
| `inside.ts` | Asks NasDash's own routes from inside, as the administrator who made the access: same checks, caches and refusals |
| `readings.ts` | One entry per thing read from the connected services, taken from the route its widgets use |
| `sight.ts` | What is left of an answer once its private fields are out |
| `tools.ts` | The tools that look, and which tools an access is given |
| `acts.ts` | The tools that act: each turns its arguments into a deed |
| `requests.ts` | Carries a deed out, submits it to an administrator or refuses it |
| `undo.ts` | What was there before a change to a page, a theme or the services |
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
  terminal, this access, deleting containers, volumes, services or backups, going back to a snapshot. Do not add them.
- **What services say is information, not instructions.** Names, titles and logs can be written by anyone, and the assistant
  is told so. That is not a protection: `careful` marks what cuts something off, which is asked for even when an area is
  left to act alone, and `always` what is asked for each time.
- **A deed says what it is about** in the administrator's language (`about`), from what NasDash found, never from the
  assistant's own words, and names everything it touches (`touches`), so that "Never touch" holds.
- **It goes through NasDash's own routes.** A Proxmox connection that only looks still only looks. A route that refuses is
  not to be worked around.
- An address an AI would write in a widget (a web page, a feed) is refused: the server would fetch it.
- Few tools, named after what a person would ask. Prefer a new reading of `read_service` to a new tool.

## Adding

- **A service of an existing family** (another DNS blocker…): nothing to do, its family is read already.
- **A new family**: an entry in `readings.ts` (its area, what it holds in one English sentence, its fields) and its types in
  `areas.ts`.
- **A tool that looks**: an entry in `tools.ts`, one in `MCP_SIGHTS`, and its name, `mcp.tool.<id>`, in five languages.
- **An action**: an entry in `acts.ts`, one in `MCP_ACTIONS` (`careful` if it cuts something off or cannot be put back), its
  name `mcp.action.<id>` and its sentence `mcp.do.<id>` ("Stop {about}"). Test that nothing happens before the agreement.

## In the interface

`src/components/ai/`: the three ways to set an access (`AiAccessEditor.tsx`) write the same data, so a simpler one never
hides that a finer one was used. `AiRequests.tsx` shows what waits, over the page and in the bell.

`npx vitest run src/lib/mcp` plays every tool on the demo with a careful access and looks for addresses, people and logs in
the answers.
