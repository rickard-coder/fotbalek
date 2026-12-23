import { Hono } from "hono"
import { requireAdmin } from "../auth/require-user"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { Refusal } from "../refusal"
import { createInvite } from "../services/create-invite"
import { listAccounts } from "../services/list-accounts"
import { removeAccess } from "../services/remove-access"

export const AGENT_OWN_RECOVERY =
	"An agent can't create a recovery link for its own account. Do it in the app."

export const admin = new Hono<{ Bindings: Env }>()
	.get("/users", requireAdmin, async (c) =>
		c.json(await listAccounts({ db: getDb(c.env) })),
	)
	.post("/users/:id/recovery-invite", requireAdmin, async (c) => {
		const recoveryFor = c.req.param("id")
		// The link opens a browser session, which would outlive the agent's own access.
		if (c.env.AGENT_USER?.id === recoveryFor) {
			throw new Refusal(403, AGENT_OWN_RECOVERY)
		}
		return c.json(
			await createInvite({
				db: getDb(c.env),
				env: c.env,
				actor: c.var.user,
				recoveryFor,
			}),
			201,
		)
	})
	.post("/users/:id/remove-access", requireAdmin, async (c) => {
		await removeAccess({
			db: getDb(c.env),
			actor: c.var.user,
			userId: c.req.param("id"),
		})
		return c.json({ ok: true })
	})
