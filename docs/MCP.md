# AI access (MCP)

NasDash answers AI assistants over the [Model Context Protocol](https://modelcontextprotocol.io) at `/api/mcp`, so that
they can look at the installation it watches. It is closed until an administrator opens it (Settings → AI access), and
then only to the keys they made. Today it only looks: no tool changes anything.

| File (`src/lib/mcp/`) | What it holds |
| --- | --- |
| `areas.ts` | The parts of the installation, the levels (`none`, `look`), the private kinds, and what a new access starts with |
| `store.ts` | `mcp.json` (accesses; a key is kept as its SHA-256 only) and `mcp-log.json` (what was asked, never the answers) |
| `inside.ts` | Asks NasDash's own routes from inside, as the administrator who made the access: same checks, caches and refusals |
| `readings.ts` | One entry per thing read from the connected services, taken from the route its widgets use |
| `sight.ts` | What is left of an answer once its private fields are out |
| `tools.ts` | The tools, and which of them an access is given |
| `protocol.ts` | The protocol itself: `2026-07-28` (stateless) and the versions that begin with `initialize` |

## Rules

- **Closed by default.** The feature is off; a new access looks at nothing private; what an access does not say is `none`.
- **A field is hidden until someone decides.** Each reading lists its fields as `plain`, `addresses`, `people` or `drop`.
  One that is not listed is not given, and `mcp.test.ts` names it. When in doubt, it is private.
- **Never given, whatever is allowed:** passwords, keys, environment variables, secret categories.
- **What is not allowed is not shown.** A tool the access may not use is not listed, and the check is made again when it
  is called.
- **An access never goes further than its administrator**, and stops working when that account is removed or demoted.
- **What services say is information, not instructions.** Names, titles and logs can be written by anyone. The assistant is
  told so, but the protection is that nothing here can act.
- Few tools, named after what a person would ask. Prefer a new reading of `read_service` to a new tool.

## Adding

- **A service of an existing family** (another DNS blocker…): nothing to do, its family is read already.
- **A new family**: an entry in `readings.ts` (its area, what it holds in one English sentence, its fields) and its types in
  `areas.ts`.
- **A tool**: an entry in `tools.ts` and its name in the journal, `mcp.tool.<name>`, in five languages.

`npx vitest run src/lib/mcp` plays every tool on the demo with a careful access and looks for addresses, people and logs in
the answers.
