import { eq } from "drizzle-orm"
import { Hono } from "hono"
import { createMiddleware } from "hono/factory"
import { requireUser, type SessionUser } from "../auth/require-user"
import { getDb } from "../db/get-db"
import { match, matchPlayer } from "../db/schema"
import { canCancelLive } from "../domain/permissions"
import type { Env } from "../env"
import { Refusal } from "../refusal"
import { cancelMatch } from "../services/cancel-match"
import { MATCH_MISSING } from "../services/get-finished-match"
import { getLiveMatch, listLiveMatches } from "../services/list-live-matches"
import { pauseMatch } from "../services/pause-match"
import { removeGoal } from "../services/remove-goal"
import { resumeMatch } from "../services/resume-match"
import {
	scoreGoal,
	scoreGoalInput,
	seenGoalInput,
} from "../services/score-goal"
import {
	startLiveMatch,
	startLiveMatchInput,
} from "../services/start-live-match"
import { swapRoles } from "../services/swap-roles"
import { undoGoal, undoGoalInput } from "../services/undo-goal"
import { validated } from "../validated"
import { viewerIdOf } from "./viewer-id-of"

type UserEnv = { Bindings: Env; Variables: { user: SessionUser } }

export const LIVE_DRIVERS_ONLY =
	"Only its players, whoever started it or an admin can control this match."

// Scoring, swaps, pause and resume follow the same rule as cancelling: a player
// of the match, the one who started it, or the admin.
const drivesLive = createMiddleware<UserEnv>(async (c, next) => {
	const db = getDb(c.env)
	const id = c.req.param("id")!
	const [[row], seats] = await db.batch([
		db
			.select({ createdBy: match.createdBy, deletedAt: match.deletedAt })
			.from(match)
			.where(eq(match.id, id)),
		db
			.select({ playerId: matchPlayer.playerId })
			.from(matchPlayer)
			.where(eq(matchPlayer.matchId, id)),
	])
	if (!row || row.deletedAt !== null) throw new Refusal(404, MATCH_MISSING)
	const verdict = canCancelLive({
		viewer: c.var.user,
		match: {
			createdBy: row.createdBy,
			playerIds: seats.map((seat) => seat.playerId),
		},
	})
	if (!verdict.ok) throw new Refusal(403, LIVE_DRIVERS_ONLY)
	await next()
})

export const live = new Hono<{ Bindings: Env }>()
	.get("/", async (c) =>
		c.json(
			await listLiveMatches({
				db: getDb(c.env),
				viewerId: await viewerIdOf(c),
			}),
		),
	)
	.get("/:id", async (c) =>
		c.json(
			await getLiveMatch({
				db: getDb(c.env),
				id: c.req.param("id"),
				viewerId: await viewerIdOf(c),
			}),
		),
	)
	.post(
		"/",
		requireUser,
		validated({ target: "json", schema: startLiveMatchInput }),
		async (c) =>
			c.json(
				await startLiveMatch({
					db: getDb(c.env),
					actor: c.var.user,
					...c.req.valid("json"),
				}),
				201,
			),
	)
	.post(
		"/:id/goal",
		requireUser,
		validated({ target: "json", schema: seenGoalInput }),
		drivesLive,
		async (c) =>
			c.json(
				await scoreGoal({
					db: getDb(c.env),
					actor: c.var.user,
					id: c.req.param("id"),
					...c.req.valid("json"),
				}),
			),
	)
	.post(
		"/:id/remove-goal",
		requireUser,
		validated({ target: "json", schema: seenGoalInput }),
		drivesLive,
		async (c) =>
			c.json(
				await removeGoal({
					db: getDb(c.env),
					actor: c.var.user,
					id: c.req.param("id"),
					...c.req.valid("json"),
				}),
			),
	)
	.post(
		"/:id/swap-roles",
		requireUser,
		validated({ target: "json", schema: scoreGoalInput }),
		drivesLive,
		async (c) =>
			c.json(
				await swapRoles({
					db: getDb(c.env),
					actor: c.var.user,
					id: c.req.param("id"),
					...c.req.valid("json"),
				}),
			),
	)
	.post(
		"/:id/undo-goal",
		requireUser,
		validated({ target: "json", schema: undoGoalInput }),
		drivesLive,
		async (c) =>
			c.json(
				await undoGoal({
					db: getDb(c.env),
					actor: c.var.user,
					id: c.req.param("id"),
					...c.req.valid("json"),
				}),
			),
	)
	.post("/:id/pause", requireUser, drivesLive, async (c) =>
		c.json(
			await pauseMatch({
				db: getDb(c.env),
				actor: c.var.user,
				id: c.req.param("id"),
			}),
		),
	)
	.post("/:id/resume", requireUser, drivesLive, async (c) =>
		c.json(
			await resumeMatch({
				db: getDb(c.env),
				actor: c.var.user,
				id: c.req.param("id"),
			}),
		),
	)
	.post("/:id/cancel", requireUser, async (c) =>
		c.json(
			await cancelMatch({
				db: getDb(c.env),
				actor: c.var.user,
				id: c.req.param("id"),
			}),
		),
	)
