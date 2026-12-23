import { and, eq, isNull } from "drizzle-orm"
import { Hono } from "hono"
import { createMiddleware } from "hono/factory"
import { type Db, getDb } from "../db/get-db"
import { match } from "../db/schema"
import type { Env } from "../env"
import { Refusal } from "../refusal"
import { removeGoal } from "../services/remove-goal"
import { scoreGoal, scoreGoalInput } from "../services/score-goal"
import { validated } from "../validated"

export const TABLE_OFF = "The table isn't turned on here."
export const TABLE_DENIED = "Wrong table token."
export const NOTHING_RUNNING = "No match is running."

// The name the history shows for goals the table scored.
export const TABLE_NAME = "Table"

const BEARER = /^Bearer (.+)$/

const digest = async (text: string) =>
	crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))

// Compares digests, so neither the length nor the content of the token leaks through timing.
export const tokenMatches = async (given: string, expected: string) => {
	const [a, b] = await Promise.all([digest(given), digest(expected)])
	return crypto.subtle.timingSafeEqual(a, b)
}

// A scoring device such as a camera over the table: it holds TABLE_TOKEN and
// nothing else. Without the secret the routes do not exist.
const requireTable = createMiddleware<{ Bindings: Env }>(async (c, next) => {
	const expected = c.env.TABLE_TOKEN
	if (!expected) throw new Refusal(404, TABLE_OFF)
	const given = BEARER.exec(c.req.header("authorization") ?? "")?.[1]
	if (!given || !(await tokenMatches(given, expected))) {
		throw new Refusal(401, TABLE_DENIED)
	}
	await next()
})

// The table only ever scores the one match that is running now (a paused one
// is left alone). It acts for whoever started that match, so the history keeps
// a real account behind every change, and is shown as "Table".
const runningMatch = async (db: Db) => {
	const [row] = await db
		.select({ id: match.id, createdBy: match.createdBy })
		.from(match)
		.where(and(eq(match.status, "live"), isNull(match.deletedAt)))
		.limit(1)
	if (!row) throw new Refusal(409, NOTHING_RUNNING)
	return {
		id: row.id,
		actor: {
			id: row.createdBy,
			name: TABLE_NAME,
			playerId: null,
			role: "member" as const,
		},
	}
}

export const table = new Hono<{ Bindings: Env }>()
	.post(
		"/goal",
		requireTable,
		validated({ target: "json", schema: scoreGoalInput }),
		async (c) => {
			const db = getDb(c.env)
			return c.json(
				await scoreGoal({
					db,
					...(await runningMatch(db)),
					...c.req.valid("json"),
				}),
			)
		},
	)
	.post(
		"/remove-goal",
		requireTable,
		validated({ target: "json", schema: scoreGoalInput }),
		async (c) => {
			const db = getDb(c.env)
			return c.json(
				await removeGoal({
					db,
					...(await runningMatch(db)),
					...c.req.valid("json"),
				}),
			)
		},
	)
