import { Hono } from "hono"
import { requireUser } from "../auth/require-user"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { cancelMatch } from "../services/cancel-match"
import { getLiveMatch, listLiveMatches } from "../services/list-live-matches"
import { pauseMatch } from "../services/pause-match"
import { removeGoal } from "../services/remove-goal"
import { resumeMatch } from "../services/resume-match"
import { scoreGoal, scoreGoalInput } from "../services/score-goal"
import {
	startLiveMatch,
	startLiveMatchInput,
} from "../services/start-live-match"
import { swapRoles } from "../services/swap-roles"
import { undoGoal } from "../services/undo-goal"
import { validated } from "../validated"
import { viewerIdOf } from "./viewer-id-of"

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
		validated({ target: "json", schema: scoreGoalInput }),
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
		validated({ target: "json", schema: scoreGoalInput }),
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
	.post("/:id/undo-goal", requireUser, async (c) =>
		c.json(
			await undoGoal({
				db: getDb(c.env),
				actor: c.var.user,
				id: c.req.param("id"),
			}),
		),
	)
	.post("/:id/pause", requireUser, async (c) =>
		c.json(
			await pauseMatch({
				db: getDb(c.env),
				actor: c.var.user,
				id: c.req.param("id"),
			}),
		),
	)
	.post("/:id/resume", requireUser, async (c) =>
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
