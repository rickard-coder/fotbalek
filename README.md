# Fotbálek

Score tracker for the office foosball table. One Cloudflare Worker serves the
React app as static assets and a Hono API under `/api`, backed by D1 through
Drizzle.

## Setup

```bash
bun install
cp .dev.vars.example .dev.vars
bun run db:migrate:local
bun run dev
```

`bun run dev` serves the app and the API on one Vite dev server
(`http://localhost:5173`, health check at `/api/health`).

Vitest and the Workers test pool need a real Node on `PATH` (Node 24).

## Scripts

| Script | What it does |
| --- | --- |
| `dev` | Vite dev server with the Worker running in workerd |
| `build` | typecheck, then build the client and the Worker into `dist/` |
| `test` | Vitest inside the Workers runtime; D1 starts empty per test file and is shared by the tests in it |
| `typecheck` | `tsc -b` over the app, the Worker and the config files |
| `lint` / `format` | Biome check, read-only / with `--write` |
| `db:generate` | drizzle-kit: new SQL migration in `migrations/` from the schema |
| `db:migrate:local` / `db:migrate:remote` | apply migrations to the local / production D1 |
| `cf-typegen` | regenerate `worker-configuration.d.ts` after a compatibility change |
| `deploy` | build and `wrangler deploy` |

## Secrets

`.dev.vars` holds the local values and is git-ignored. In production each one is
set with `wrangler secret put <NAME>`:

- `BETTER_AUTH_SECRET`: session signing secret.
- `APP_URL`: the public origin; passkeys are bound to its hostname.
- `SETUP_TOKEN`: one-time token that creates the first (admin) account.
- `TABLE_TOKEN` (optional): bearer token of a scoring device over the table, such
  as a camera that detects goals. With it, `POST /api/table/goal` and
  `POST /api/table/remove-goal` (body `{"side": "blue" | "orange"}`, header
  `Authorization: Bearer <token>`) add or take back one goal in the match that is
  running now, and nothing else; a paused or finished match is left alone. The
  history shows these changes as "Table", on behalf of whoever started the match.
  Without the secret the routes answer 404.

## Agents (MCP)

`/mcp` is an MCP server, so an AI agent can do what a person can do in the app,
such as log a match. The agent signs in through OAuth: it opens `/propojit`,
where a signed-in person allows it. From then on it acts as that person, with
their permissions, and its changes are in the history under their name. "Agents"
on the account page lists connected agents and disconnects them.

- Claude Code: `claude mcp add --transport http fotbalek https://<host>/mcp`,
  then `/mcp` in a session to sign in.
- claude.ai: Settings → Connectors → add a custom connector with the URL
  `https://<host>/mcp`.

Connected agents are rows in the `agent` table: once a row is gone, its tokens
stop working. The tokens themselves and registered clients live in the KV
namespace bound as `OAUTH_KV`. The tools are in `worker/agents/tools`.
