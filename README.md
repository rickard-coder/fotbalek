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
