import { createScheduledController } from "cloudflare:test"
import { env } from "cloudflare:workers"
import { and, eq } from "drizzle-orm"
import { beforeAll, beforeEach, describe, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
	signInMember,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { change, match, matchPlayer, matchSegment } from "../db/schema"
import worker from "../index"
import { autoPause } from "../jobs/auto-pause"
import { MATCH_OVER } from "../services/check-live-status"
import { pauseLive } from "../services/pause-match"
import { SCORE_CHANGED } from "../services/seen-score"

type Side = "blue" | "orange"
type Role = "defense" | "attack"
type Seat = { id: string; name: string; role: Role | null }
type RoleSwap = { side: Side; scoreBlue: number; scoreOrange: number }

type LiveBody = {
	id: string
	mode: "1v1" | "2v2" | "2v1"
	status: "live" | "paused" | "finished"
	scoreBlue: number
	scoreOrange: number
	goalLog: Side[]
	roleSwaps: RoleSwap[]
	playingTimeMs: number
	version: number
	blue: Seat[]
	orange: Seat[]
}

type LiveListBody = { running: LiveBody | null; paused: LiveBody[] }

type StartParams = {
	mode?: string
	blue: string[]
	orange: string[]
	cookie?: string
}

type InsertLiveParams = {
	lastScoreAt: number | null
	segments: { startedAt: number; endedAt: number | null }[]
}

const MINUTE_MS = 60_000

const db = getDb(env)
let admin: { cookie: string; userId: string }
const ids: Record<string, string> = {}

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	for (const name of ["Tereza Nová", "Ondra", "Filip Malý", "Adam"]) {
		const response = await apiRequest({
			path: "/api/players",
			method: "POST",
			cookie: admin.cookie,
			body: { name },
		})
		const { id } = await response.json<{ id: string }>()
		ids[name.split(" ")[0]!] = id
	}
})

// The same players come back to a match that still runs, so none is left over
// from the test before.
beforeEach(async () => {
	await db.batch(pauseLive({ db, now: Date.now() }))
})

const startMatch = ({
	mode,
	blue,
	orange,
	cookie = admin.cookie,
}: StartParams) =>
	apiRequest({
		path: "/api/live",
		method: "POST",
		cookie,
		body: { mode: mode ?? (blue.length === 2 ? "2v2" : "1v1"), blue, orange },
	})

const started = async (params: StartParams) => {
	const response = await startMatch(params)
	if (response.status !== 201) throw new Error(await response.text())
	return (await response.json<LiveBody>()).id
}

const act = (id: string, action: string, body?: unknown) =>
	apiRequest({
		path: `/api/live/${id}/${action}`,
		method: "POST",
		cookie: admin.cookie,
		body,
	})

const goal = (id: string, side: Side) => act(id, "goal", { side })

const listLive = async () =>
	(await apiRequest({ path: "/api/live" })).json<LiveListBody>()

const matchRow = (id: string) =>
	db.select().from(match).where(eq(match.id, id)).get()

const seatRows = (id: string) =>
	db
		.select({
			side: matchPlayer.side,
			position: matchPlayer.position,
			playerId: matchPlayer.playerId,
			role: matchPlayer.role,
		})
		.from(matchPlayer)
		.where(eq(matchPlayer.matchId, id))
		.orderBy(matchPlayer.side, matchPlayer.position)

const segmentsOf = (id: string) =>
	db
		.select()
		.from(matchSegment)
		.where(eq(matchSegment.matchId, id))
		.orderBy(matchSegment.startedAt)

const changesOf = (id: string) =>
	db
		.select()
		.from(change)
		.where(and(eq(change.entity, "match"), eq(change.entityId, id)))
		.orderBy(change.at)

const setScore = (id: string, scoreBlue: number, scoreOrange: number) =>
	db
		.update(match)
		.set({
			scoreBlue,
			scoreOrange,
			goalLog: [
				...Array<Side>(scoreBlue).fill("blue"),
				...Array<Side>(scoreOrange).fill("orange"),
			],
		})
		.where(eq(match.id, id))

const insertLive = async ({ lastScoreAt, segments }: InsertLiveParams) => {
	const id = crypto.randomUUID()
	await db.batch([
		db.insert(match).values({
			id,
			mode: "1v1",
			status: "live",
			scoreBlue: lastScoreAt === null ? 0 : 1,
			goalLog: lastScoreAt === null ? [] : ["blue"],
			lastScoreAt,
			playedAt: segments[0]!.startedAt,
			createdBy: admin.userId,
			updatedAt: segments[0]!.startedAt,
		}),
		db.insert(matchPlayer).values([
			{ matchId: id, side: "blue", position: 0, playerId: ids.Tereza! },
			{ matchId: id, side: "orange", position: 0, playerId: ids.Ondra! },
		]),
		db
			.insert(matchSegment)
			.values(segments.map((segment) => ({ matchId: id, ...segment }))),
	])
	return id
}

describe("start", () => {
	it("needs a signed-in user", async () => {
		const response = await startMatch({
			blue: [ids.Tereza!],
			orange: [ids.Ondra!],
			cookie: "",
		})

		expect(response.status).toBe(401)
	})

	it("refuses a lineup that breaks the rules", async () => {
		const response = await apiRequest({
			path: "/api/live",
			method: "POST",
			cookie: admin.cookie,
			body: { mode: "2v2", blue: [ids.Tereza], orange: [ids.Ondra] },
		})

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({
			message: "A 2v2 match has two players per team.",
		})
	})

	it("refuses a player who does not exist", async () => {
		const response = await startMatch({
			blue: [ids.Tereza!],
			orange: ["nobody"],
		})

		expect(response.status).toBe(404)
		expect(await response.json()).toEqual({
			message: "This player doesn't exist.",
		})
	})

	it("creates a live match with an open segment and shows it as running", async () => {
		const response = await startMatch({
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
		})

		expect(response.status).toBe(201)
		const body = await response.json<LiveBody>()
		expect(body).toMatchObject({
			mode: "2v2",
			status: "live",
			scoreBlue: 0,
			scoreOrange: 0,
			goalLog: [],
			blue: [
				{ id: ids.Tereza, name: "Tereza Nová" },
				{ id: ids.Ondra, name: "Ondra" },
			],
			orange: [
				{ id: ids.Filip, name: "Filip Malý" },
				{ id: ids.Adam, name: "Adam" },
			],
		})
		expect(await matchRow(body.id)).toMatchObject({
			status: "live",
			createdBy: admin.userId,
			deletedAt: null,
		})
		expect(await segmentsOf(body.id)).toMatchObject([
			{ startedAt: expect.any(Number), endedAt: null },
		])
		expect((await listLive()).running).toMatchObject({
			id: body.id,
			playingTimeMs: expect.any(Number),
		})
		expect(await changesOf(body.id)).toEqual([])
	})

	it("pauses the running match and closes its segment", async () => {
		const first = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		const second = await started({ blue: [ids.Filip!], orange: [ids.Adam!] })

		expect(await matchRow(first)).toMatchObject({
			status: "paused",
			version: 2,
		})
		expect(await segmentsOf(first)).toMatchObject([
			{ endedAt: expect.any(Number) },
		])
		const { running, paused } = await listLive()
		expect(running?.id).toBe(second)
		expect(paused.map((listed) => listed.id)).toContain(first)
	})

	it("opens the running match for its teams, on whichever sides", async () => {
		const teams = {
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
		}
		const id = await started(teams)
		await goal(id, "blue")

		const again = await startMatch(teams)
		const swapped = await startMatch({
			blue: [ids.Adam!, ids.Filip!],
			orange: [ids.Tereza!, ids.Ondra!],
		})

		expect(await again.json()).toMatchObject({ id, scoreBlue: 1 })
		expect(await swapped.json()).toMatchObject({ id, scoreBlue: 1 })
		expect(await matchRow(id)).toMatchObject({ status: "live", version: 2 })
	})

	it("starts one match for two phones asking at once", async () => {
		const other = await started({ blue: [ids.Filip!], orange: [ids.Adam!] })
		const before = (await listLive()).paused.length

		const opened = await Promise.all([
			started({ blue: [ids.Tereza!], orange: [ids.Ondra!] }),
			started({ blue: [ids.Ondra!], orange: [ids.Tereza!] }),
		])

		expect(new Set(opened).size).toBe(1)
		const { running, paused } = await listLive()
		expect(running?.id).toBe(opened[0])
		expect(paused).toHaveLength(before + 1)
		expect(paused.map((listed) => listed.id)).toContain(other)
	})

	it("starts anew for other teams of the same players", async () => {
		const first = await started({
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
		})

		const second = await started({
			blue: [ids.Tereza!, ids.Filip!],
			orange: [ids.Ondra!, ids.Adam!],
		})

		expect(second).not.toBe(first)
		expect(await matchRow(first)).toMatchObject({ status: "paused" })
	})

	it("starts anew when the same match is only paused", async () => {
		const players = { blue: [ids.Tereza!], orange: [ids.Ondra!] }
		const first = await started(players)
		await act(first, "pause")

		expect(await started(players)).not.toBe(first)
		expect(await matchRow(first)).toMatchObject({ status: "paused" })
	})

	it("can be read without signing in", async () => {
		const response = await apiRequest({ path: "/api/live" })

		expect(response.status).toBe(200)
	})
})

describe("goal", () => {
	it("adds the goal to its side and to the log", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		await goal(id, "blue")
		await goal(id, "orange")
		const response = await goal(id, "blue")

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			id,
			status: "live",
			scoreBlue: 2,
			scoreOrange: 1,
			goalLog: ["blue", "orange", "blue"],
			version: 4,
		})
		expect(await matchRow(id)).toMatchObject({
			scoreBlue: 2,
			scoreOrange: 1,
			lastScoreAt: expect.any(Number),
		})
	})

	it("finishes a 2 na 1 at 10 and stores it as 2 na 1", async () => {
		const id = await started({
			mode: "2v1",
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!],
		})

		for (let scored = 0; scored < 10; scored++) await goal(id, "blue")

		const response = await apiRequest({ path: `/api/matches/${id}` })
		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			mode: "2v1",
			scoreBlue: 10,
			scoreOrange: 0,
			orange: [{ id: ids.Filip }],
		})
	})

	it("finishes the match with the 10th goal and logs it once", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await setScore(id, 9, 7)
		const [open] = await segmentsOf(id)
		const startedAt = Date.now() - 3 * MINUTE_MS
		await db.batch([
			db
				.update(matchSegment)
				.set({ startedAt })
				.where(eq(matchSegment.id, open!.id)),
			db.insert(matchSegment).values({
				matchId: id,
				startedAt: startedAt - 10 * MINUTE_MS,
				endedAt: startedAt - 8 * MINUTE_MS,
			}),
		])
		const before = Date.now()

		const response = await goal(id, "blue")

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			status: "finished",
			scoreBlue: 10,
			scoreOrange: 7,
		})
		const row = (await matchRow(id))!
		const segments = await segmentsOf(id)
		expect(segments.every((segment) => segment.endedAt !== null)).toBe(true)
		expect(row).toMatchObject({ status: "finished", scoreBlue: 10 })
		expect(row.playedAt).toBeGreaterThanOrEqual(before)
		expect(segments.at(-1)!.endedAt).toBe(row.playedAt)
		expect(row.durationMs).toBe(
			segments.reduce(
				(total, segment) => total + segment.endedAt! - segment.startedAt,
				0,
			),
		)
		expect(row.durationMs).toBeGreaterThanOrEqual(5 * MINUTE_MS)
		expect(await changesOf(id)).toMatchObject([
			{
				action: "create",
				summary: "Recorded match Tereza 10:7 Ondra",
				before: null,
				after: {
					entity: "match",
					version: row.version,
					rows: { match: [{ status: "finished", scoreBlue: 10 }] },
				},
			},
		])
		expect((await listLive()).running?.id).not.toBe(id)
		const listed = await apiRequest({ path: `/api/matches/${id}` })
		expect(await listed.json()).toMatchObject({ scoreBlue: 10, scoreOrange: 7 })
	})

	it("lets exactly one of two goals of the side leading 10:9 finish the match", async () => {
		for (const side of ["blue", "blue", "blue", "orange", "orange"] as const) {
			const id = await started({ blue: [ids.Filip!], orange: [ids.Adam!] })
			const leading = side === "blue"
			await setScore(id, leading ? 10 : 9, leading ? 9 : 10)

			const responses = await Promise.all([goal(id, side), goal(id, side)])

			const statuses = responses.map((response) => response.status)
			expect(statuses.toSorted()).toEqual([200, 409])
			const refused = responses.find((response) => response.status === 409)!
			expect(await refused.json()).toEqual({ message: MATCH_OVER })
			expect(await matchRow(id)).toMatchObject({
				status: "finished",
				scoreBlue: leading ? 11 : 9,
				scoreOrange: leading ? 9 : 11,
				goalLog: expect.toSatisfy((log: unknown[]) => log.length === 20),
			})
			expect(await changesOf(id)).toMatchObject([{ action: "create" }])
		}
	})

	it("plays on at 10:9 and finishes once a side leads by 2", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await setScore(id, 9, 9)

		for (const side of ["blue", "orange", "blue", "orange", "blue"] as const) {
			const response = await goal(id, side)
			expect(await response.json()).toMatchObject({ status: "live" })
		}
		const response = await goal(id, "blue")

		expect(await response.json()).toMatchObject({
			status: "finished",
			scoreBlue: 13,
			scoreOrange: 11,
		})
		expect(await changesOf(id)).toMatchObject([
			{ summary: "Recorded match Tereza 13:11 Ondra" },
		])
	})

	it("refuses a goal once the match is over", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await setScore(id, 9, 0)
		await goal(id, "blue")

		const response = await goal(id, "orange")

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: MATCH_OVER })
		expect(await matchRow(id)).toMatchObject({ scoreBlue: 10, scoreOrange: 0 })
	})

	it("refuses a goal on a paused match", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await act(id, "pause")

		const response = await goal(id, "blue")

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: "This match is paused." })
	})

	it("answers 404 for a match that does not exist", async () => {
		const response = await goal("missing", "blue")

		expect(response.status).toBe(404)
		expect(await response.json()).toEqual({
			message: "This match doesn't exist.",
		})
	})

	it("counts one goal when two phones saw the same score", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await goal(id, "blue")
		const seen = { scoreBlue: 1, scoreOrange: 0 }

		const responses = await Promise.all([
			act(id, "goal", { side: "orange", seen }),
			act(id, "goal", { side: "orange", seen }),
		])

		const statuses = responses.map((response) => response.status)
		expect(statuses.toSorted()).toEqual([200, 409])
		const refused = responses.find((response) => response.status === 409)!
		expect(await refused.json()).toEqual({ message: SCORE_CHANGED })
		expect(await matchRow(id)).toMatchObject({
			scoreBlue: 1,
			scoreOrange: 1,
			goalLog: ["blue", "orange"],
		})
	})

	it("says the match is over rather than that its score changed", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await setScore(id, 9, 0)
		const seen = { scoreBlue: 9, scoreOrange: 0 }
		await act(id, "goal", { side: "blue", seen })

		const response = await act(id, "goal", { side: "blue", seen })

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: MATCH_OVER })
	})

	it("refuses a side that is not blue or orange", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		const response = await act(id, "goal", { side: "red" })

		expect(response.status).toBe(400)
	})
})

describe("undo goal", () => {
	it("takes the last goal off its side until there is none", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await goal(id, "blue")
		await goal(id, "orange")

		const first = await act(id, "undo-goal")
		const second = await act(id, "undo-goal")
		const third = await act(id, "undo-goal")

		expect(first.status).toBe(200)
		expect(await first.json()).toMatchObject({
			scoreBlue: 1,
			scoreOrange: 0,
			goalLog: ["blue"],
		})
		expect(await second.json()).toMatchObject({
			scoreBlue: 0,
			scoreOrange: 0,
			goalLog: [],
		})
		expect(third.status).toBe(409)
		expect(await third.json()).toEqual({ message: "No goals yet." })
	})
})

describe("undo and remove goal from a phone behind the score", () => {
	it("leaves the goal that phone has not seen", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await goal(id, "blue")
		await goal(id, "orange")
		const seen = { scoreBlue: 1, scoreOrange: 0 }

		const responses = await Promise.all([
			act(id, "undo-goal", { seen }),
			act(id, "remove-goal", { side: "blue", seen }),
		])

		for (const response of responses) {
			expect(response.status).toBe(409)
			expect(await response.json()).toEqual({ message: SCORE_CHANGED })
		}
		expect(await matchRow(id)).toMatchObject({ goalLog: ["blue", "orange"] })
	})

	it("goes through at the score it shows", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await goal(id, "blue")
		await goal(id, "orange")

		await act(id, "undo-goal", { seen: { scoreBlue: 1, scoreOrange: 1 } })
		const response = await act(id, "remove-goal", {
			side: "blue",
			seen: { scoreBlue: 1, scoreOrange: 0 },
		})

		expect(await response.json()).toMatchObject({ goalLog: [] })
	})
})

describe("remove goal", () => {
	it("takes a goal back from the side that did not score last", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await goal(id, "blue")
		await goal(id, "orange")
		await goal(id, "blue")

		const response = await act(id, "remove-goal", { side: "orange" })

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			id,
			status: "live",
			scoreBlue: 2,
			scoreOrange: 0,
			goalLog: ["blue", "blue"],
		})
	})

	it("removes the last goal of that side", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		for (const side of ["blue", "orange", "blue", "orange"] as const) {
			await goal(id, side)
		}

		const response = await act(id, "remove-goal", { side: "blue" })

		expect(await response.json()).toMatchObject({
			scoreBlue: 1,
			scoreOrange: 2,
			goalLog: ["blue", "orange", "orange"],
		})
	})

	it("refuses a side that has no goal", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await goal(id, "blue")

		const response = await act(id, "remove-goal", { side: "orange" })

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "This team has no goals.",
		})
		expect(await matchRow(id)).toMatchObject({ scoreBlue: 1, scoreOrange: 0 })
	})

	it("refuses a paused match", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await goal(id, "blue")
		await act(id, "pause")

		const response = await act(id, "remove-goal", { side: "blue" })

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: "This match is paused." })
	})
})

describe("pause and resume", () => {
	it("closes the segment on pause and opens a new one on resume", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		const paused = await act(id, "pause")
		const whilePaused = await segmentsOf(id)
		const resumed = await act(id, "resume")

		expect(paused.status).toBe(200)
		expect(await paused.json()).toMatchObject({ status: "paused" })
		expect(whilePaused).toMatchObject([{ endedAt: expect.any(Number) }])
		expect(resumed.status).toBe(200)
		expect(await resumed.json()).toMatchObject({ status: "live" })
		expect(await segmentsOf(id)).toMatchObject([
			{ endedAt: expect.any(Number) },
			{ endedAt: null },
		])
		expect((await listLive()).running?.id).toBe(id)
	})

	it("pauses the running match when another one resumes", async () => {
		const first = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		const second = await started({ blue: [ids.Filip!], orange: [ids.Adam!] })

		await act(first, "resume")

		expect(await matchRow(first)).toMatchObject({ status: "live" })
		expect(await matchRow(second)).toMatchObject({ status: "paused" })
		expect(await segmentsOf(second)).toMatchObject([
			{ endedAt: expect.any(Number) },
		])
		const { running, paused } = await listLive()
		expect(running?.id).toBe(first)
		expect(paused.map((listed) => listed.id)).toContain(second)
	})

	it("stops the clock while paused", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await act(id, "pause")
		await db
			.update(matchSegment)
			.set({ startedAt: 1_000, endedAt: 43_000 })
			.where(eq(matchSegment.matchId, id))

		const { paused } = await listLive()

		expect(paused.find((listed) => listed.id === id)?.playingTimeMs).toBe(
			42_000,
		)
	})

	it("refuses to pause a paused match or resume a running one", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		const resumed = await act(id, "resume")
		await act(id, "pause")
		const paused = await act(id, "pause")

		expect(resumed.status).toBe(409)
		expect(await resumed.json()).toEqual({
			message: "This match is already running.",
		})
		expect(paused.status).toBe(409)
		expect(await paused.json()).toEqual({ message: "This match is paused." })
	})

	it("writes no history for goals, pause and resume", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		await goal(id, "blue")
		await act(id, "undo-goal")
		await goal(id, "orange")
		await act(id, "remove-goal", { side: "orange" })
		await act(id, "pause")
		await act(id, "resume")

		expect(await changesOf(id)).toEqual([])
		expect(await matchRow(id)).toMatchObject({ version: 7 })
	})
})

describe("cancel", () => {
	it("deletes the unfinished match and logs it", async () => {
		const id = await started({ blue: [ids.Filip!], orange: [ids.Adam!] })
		await goal(id, "blue")
		await goal(id, "blue")
		await goal(id, "orange")

		const response = await act(id, "cancel")

		expect(response.status).toBe(200)
		const { changeId } = await response.json<{ changeId: string }>()
		expect(await matchRow(id)).toMatchObject({
			deletedAt: expect.any(Number),
		})
		expect(await segmentsOf(id)).toMatchObject([
			{ endedAt: expect.any(Number) },
		])
		expect(
			await db.select().from(change).where(eq(change.id, changeId)).get(),
		).toMatchObject({
			action: "cancel",
			summary: "Canceled live match Filip 2:1 Adam",
			before: { rows: { match: [{ deletedAt: null }] } },
			after: { rows: { match: [{ deletedAt: expect.any(Number) }] } },
		})
		const { running, paused } = await listLive()
		expect(running?.id).not.toBe(id)
		expect(paused.map((listed) => listed.id)).not.toContain(id)
		expect((await apiRequest({ path: `/api/live/${id}` })).status).toBe(404)
	})

	it("comes back paused when the cancel is undone", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await goal(id, "orange")
		const { changeId } = await (await act(id, "cancel")).json<{
			changeId: string
		}>()
		const other = await started({ blue: [ids.Filip!], orange: [ids.Adam!] })
		const { version } = (await matchRow(id))!

		const response = await apiRequest({
			path: `/api/history/${changeId}/undo`,
			method: "POST",
			cookie: admin.cookie,
		})

		expect(response.status).toBe(200)
		expect(await matchRow(id)).toMatchObject({
			status: "paused",
			deletedAt: null,
			scoreOrange: 1,
			version: version + 1,
		})
		expect(
			(await segmentsOf(id)).every((segment) => segment.endedAt !== null),
		).toBe(true)
		const { running, paused } = await listLive()
		expect(running?.id).toBe(other)
		expect(paused.map((listed) => listed.id)).toContain(id)
	})

	it("refuses to cancel a finished match", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await setScore(id, 0, 9)
		await goal(id, "orange")

		const response = await act(id, "cancel")

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: MATCH_OVER })
	})
})

describe("a match finished live", () => {
	it("is followed by its page until the end", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await setScore(id, 3, 9)
		await goal(id, "orange")

		const response = await apiRequest({ path: `/api/live/${id}` })

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			id,
			status: "finished",
			scoreBlue: 3,
			scoreOrange: 10,
		})
	})

	it("is deleted when its recording is undone", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await setScore(id, 9, 4)
		await goal(id, "blue")
		const [created] = await changesOf(id)

		const response = await apiRequest({
			path: `/api/history/${created!.id}/undo`,
			method: "POST",
			cookie: admin.cookie,
		})

		expect(response.status).toBe(200)
		expect(await matchRow(id)).toMatchObject({
			deletedAt: expect.any(Number),
		})
	})

	it("cannot be edited as a final score while live or paused", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		const live = await apiRequest({
			path: `/api/matches/${id}`,
			method: "PATCH",
			cookie: admin.cookie,
			body: { scoreBlue: 10, version: 1 },
		})
		await act(id, "pause")
		const paused = await apiRequest({
			path: `/api/matches/${id}`,
			method: "PATCH",
			cookie: admin.cookie,
			body: { scoreBlue: 10, version: 2 },
		})

		for (const response of [live, paused]) {
			expect(response.status).toBe(409)
			expect(await response.json()).toEqual({
				message: "This match is still being played.",
			})
		}
	})
})

describe("a match stuck at 10", () => {
	const stuck = async (status: "live" | "paused") => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await setScore(id, 10, 4)
		await db.update(match).set({ status }).where(eq(match.id, id))
		return id
	}

	it("is finished and logged once someone reads it", async () => {
		const id = await stuck("live")

		const response = await apiRequest({ path: `/api/live/${id}` })

		expect(await response.json()).toMatchObject({ status: "finished" })
		expect(await matchRow(id)).toMatchObject({ status: "finished" })
		const [logged] = await changesOf(id)
		expect(logged).toMatchObject({
			action: "create",
			actorUserId: admin.userId,
			actorName: "Fotbálek (automatic)",
			summary: "Recorded match Tereza 10:4 Ondra",
		})
		expect((await listLive()).running?.id).not.toBe(id)
	})

	it("is still read when finishing it fails, and is left for the cron", async () => {
		const id = await stuck("live")
		await env.DB.prepare(
			"CREATE TRIGGER block_finish BEFORE UPDATE OF status ON match WHEN NEW.status = 'finished' BEGIN SELECT RAISE(ABORT, 'finish blocked'); END",
		).run()

		try {
			const one = await apiRequest({ path: `/api/live/${id}` })
			const all = await apiRequest({ path: "/api/live" })

			expect(one.status).toBe(200)
			expect(await one.json()).toMatchObject({ status: "live", scoreBlue: 10 })
			expect(all.status).toBe(200)
			expect(await changesOf(id)).toEqual([])
		} finally {
			await env.DB.prepare("DROP TRIGGER block_finish").run()
		}
	})

	it("is not one at 10:9, which plays on", async () => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await setScore(id, 10, 9)

		await worker.scheduled(
			createScheduledController({
				cron: "*/5 * * * *",
				scheduledTime: Date.now(),
			}),
			env,
		)
		const response = await apiRequest({ path: `/api/live/${id}` })

		expect(await response.json()).toMatchObject({ status: "live" })
		expect(await changesOf(id)).toEqual([])
	})

	it("is finished by the cron when nobody looks at it", async () => {
		const id = await stuck("paused")

		await worker.scheduled(
			createScheduledController({
				cron: "*/5 * * * *",
				scheduledTime: Date.now(),
			}),
			env,
		)

		expect(await matchRow(id)).toMatchObject({ status: "finished" })
	})

	it("is finished by the next goal, which is refused", async () => {
		const id = await stuck("live")

		const response = await goal(id, "orange")

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: MATCH_OVER })
		expect(await matchRow(id)).toMatchObject({
			status: "finished",
			scoreOrange: 4,
		})
	})
})

describe("autoPause", () => {
	it("pauses a match idle for 15 minutes and stops its clock at the last goal", async () => {
		const now = Date.now()
		const startedAt = now - 40 * MINUTE_MS
		const lastScoreAt = startedAt + 5 * MINUTE_MS
		const id = await insertLive({
			lastScoreAt,
			segments: [{ startedAt, endedAt: null }],
		})

		const paused = await autoPause({ db, now })

		expect(paused).toBe(1)
		expect(await matchRow(id)).toMatchObject({ status: "paused", version: 2 })
		expect(await segmentsOf(id)).toMatchObject([{ endedAt: lastScoreAt }])
	})

	it("stops the clock at the segment start when it resumed after the last goal", async () => {
		const now = Date.now()
		const lastScoreAt = now - 60 * MINUTE_MS
		const resumedAt = now - 20 * MINUTE_MS
		const id = await insertLive({
			lastScoreAt,
			segments: [
				{ startedAt: lastScoreAt - MINUTE_MS, endedAt: lastScoreAt },
				{ startedAt: resumedAt, endedAt: null },
			],
		})

		await autoPause({ db, now })

		expect(await matchRow(id)).toMatchObject({ status: "paused" })
		expect((await segmentsOf(id)).at(-1)).toMatchObject({
			startedAt: resumedAt,
			endedAt: resumedAt,
		})
	})

	it("leaves a match with a recent goal running", async () => {
		const now = Date.now()
		const id = await insertLive({
			lastScoreAt: now - 14 * MINUTE_MS,
			segments: [{ startedAt: now - 50 * MINUTE_MS, endedAt: null }],
		})

		const paused = await autoPause({ db, now })

		expect(paused).toBe(0)
		expect(await matchRow(id)).toMatchObject({ status: "live" })
		expect(await segmentsOf(id)).toMatchObject([{ endedAt: null }])
	})

	it("runs from the five-minute cron", async () => {
		const now = Date.now()
		const id = await insertLive({
			lastScoreAt: null,
			segments: [{ startedAt: now - 16 * MINUTE_MS, endedAt: null }],
		})

		await worker.scheduled(
			createScheduledController({ cron: "*/5 * * * *", scheduledTime: now }),
			env,
		)

		expect(await matchRow(id)).toMatchObject({ status: "paused" })
	})
})

describe("positions", () => {
	it("takes the starting positions from the lineup order", async () => {
		const twoOnTwo = await started({
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
		})
		const pairBlue = await started({
			mode: "2v1",
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!],
		})
		const pairOrange = await started({
			mode: "2v1",
			blue: [ids.Tereza!],
			orange: [ids.Ondra!, ids.Filip!],
		})
		const oneOnOne = await started({
			blue: [ids.Tereza!],
			orange: [ids.Ondra!],
		})

		expect(await seatRows(twoOnTwo)).toEqual([
			{ side: "blue", position: 0, playerId: ids.Tereza, role: "defense" },
			{ side: "blue", position: 1, playerId: ids.Ondra, role: "attack" },
			{ side: "orange", position: 0, playerId: ids.Filip, role: "defense" },
			{ side: "orange", position: 1, playerId: ids.Adam, role: "attack" },
		])
		expect(await seatRows(pairBlue)).toMatchObject([
			{ playerId: ids.Tereza, role: "defense" },
			{ playerId: ids.Ondra, role: "attack" },
			{ playerId: ids.Filip, role: null },
		])
		expect(await seatRows(pairOrange)).toMatchObject([
			{ playerId: ids.Tereza, role: null },
			{ playerId: ids.Ondra, role: "defense" },
			{ playerId: ids.Filip, role: "attack" },
		])
		expect(await seatRows(oneOnOne)).toMatchObject([
			{ role: null },
			{ role: null },
		])
		const body = await (
			await apiRequest({ path: `/api/live/${pairOrange}` })
		).json<LiveBody>()
		expect(body).toMatchObject({
			roleSwaps: [],
			blue: [{ id: ids.Tereza, role: null }],
			orange: [
				{ id: ids.Ondra, role: "defense" },
				{ id: ids.Filip, role: "attack" },
			],
		})
	})
})

describe("swap roles", () => {
	const swap = (id: string, side: Side) => act(id, "swap-roles", { side })

	const startedTwoOnTwo = () =>
		started({
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
		})

	it("corrects the starting positions at 0:0", async () => {
		const id = await startedTwoOnTwo()

		const response = await swap(id, "blue")

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			roleSwaps: [],
			version: 2,
			blue: [
				{ id: ids.Ondra, role: "defense" },
				{ id: ids.Tereza, role: "attack" },
			],
			orange: [
				{ id: ids.Filip, role: "defense" },
				{ id: ids.Adam, role: "attack" },
			],
		})
		expect(await seatRows(id)).toEqual([
			{ side: "blue", position: 0, playerId: ids.Ondra, role: "defense" },
			{ side: "blue", position: 1, playerId: ids.Tereza, role: "attack" },
			{ side: "orange", position: 0, playerId: ids.Filip, role: "defense" },
			{ side: "orange", position: 1, playerId: ids.Adam, role: "attack" },
		])
		expect(await matchRow(id)).toMatchObject({ roleSwaps: [], version: 2 })
	})

	it("adds a swap point at the current score and shows the current positions", async () => {
		const id = await startedTwoOnTwo()
		for (const side of ["blue", "orange", "blue"] as const) {
			await goal(id, side)
		}
		const { lastScoreAt, version } = (await matchRow(id))!

		const first = await swap(id, "orange")
		await goal(id, "orange")
		const second = await swap(id, "blue")

		expect(first.status).toBe(200)
		expect(await first.json()).toMatchObject({
			roleSwaps: [{ side: "orange", scoreBlue: 2, scoreOrange: 1 }],
			version: version + 1,
			orange: [
				{ id: ids.Adam, role: "defense" },
				{ id: ids.Filip, role: "attack" },
			],
		})
		expect(await second.json()).toMatchObject({
			blue: [
				{ id: ids.Ondra, role: "defense" },
				{ id: ids.Tereza, role: "attack" },
			],
			orange: [
				{ id: ids.Adam, role: "defense" },
				{ id: ids.Filip, role: "attack" },
			],
		})
		const row = (await matchRow(id))!
		expect(row.roleSwaps).toEqual([
			{ side: "orange", scoreBlue: 2, scoreOrange: 1 },
			{ side: "blue", scoreBlue: 2, scoreOrange: 2 },
		])
		expect(row.version).toBe(version + 3)
		expect(row.lastScoreAt).toBeGreaterThanOrEqual(lastScoreAt!)
		expect(await seatRows(id)).toMatchObject([
			{ playerId: ids.Tereza, role: "defense" },
			{ playerId: ids.Ondra, role: "attack" },
			{ playerId: ids.Filip, role: "defense" },
			{ playerId: ids.Adam, role: "attack" },
		])
		expect((await listLive()).running).toMatchObject({
			id,
			blue: [{ id: ids.Ondra }, { id: ids.Tereza }],
			orange: [{ id: ids.Adam }, { id: ids.Filip }],
		})
		expect(await changesOf(id)).toEqual([])
	})

	it("takes a swap back when the same side swaps again at the same score", async () => {
		const id = await startedTwoOnTwo()
		await goal(id, "blue")
		await swap(id, "blue")
		await swap(id, "orange")

		const response = await swap(id, "blue")

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			roleSwaps: [{ side: "orange", scoreBlue: 1, scoreOrange: 0 }],
			blue: [
				{ id: ids.Tereza, role: "defense" },
				{ id: ids.Ondra, role: "attack" },
			],
		})
		await act(id, "pause")
		const twice = await startedTwoOnTwo()
		await goal(twice, "orange")
		await swap(twice, "blue")
		await swap(twice, "blue")
		expect(await matchRow(twice)).toMatchObject({ roleSwaps: [] })
	})

	it("cancels two swaps of one side that an undone goal brings to the same score", async () => {
		const id = await startedTwoOnTwo()
		await goal(id, "blue")
		await swap(id, "blue")
		await goal(id, "orange")
		await swap(id, "blue")
		await swap(id, "orange")

		const response = await act(id, "undo-goal")

		expect(await response.json()).toMatchObject({
			scoreBlue: 1,
			scoreOrange: 0,
			roleSwaps: [{ side: "orange", scoreBlue: 1, scoreOrange: 0 }],
		})
	})

	it("leaves the last goal time alone", async () => {
		const id = await startedTwoOnTwo()
		await goal(id, "blue")
		const { lastScoreAt } = (await matchRow(id))!
		await new Promise((resolve) => setTimeout(resolve, 5))

		await swap(id, "blue")

		expect(await matchRow(id)).toMatchObject({ lastScoreAt })
	})

	it("refuses a side without positions", async () => {
		const oneOnOne = await started({
			blue: [ids.Tereza!],
			orange: [ids.Ondra!],
		})
		const twoOnOne = await started({
			mode: "2v1",
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!],
		})
		await goal(twoOnOne, "blue")

		const responses = [
			await swap(oneOnOne, "blue"),
			await swap(twoOnOne, "orange"),
		]

		for (const response of responses) {
			expect(response.status).toBe(409)
			expect(await response.json()).toEqual({
				message: "This team has no positions.",
			})
		}
		expect(await matchRow(twoOnOne)).toMatchObject({ roleSwaps: [] })
	})

	it("swaps while paused and refuses once the match is over", async () => {
		const paused = await startedTwoOnTwo()
		await goal(paused, "orange")
		await act(paused, "pause")
		const over = await startedTwoOnTwo()
		await setScore(over, 9, 2)
		await goal(over, "blue")

		const whilePaused = await swap(paused, "blue")
		const afterEnd = await swap(over, "blue")

		expect(whilePaused.status).toBe(200)
		expect(await whilePaused.json()).toMatchObject({
			status: "paused",
			roleSwaps: [{ side: "blue", scoreBlue: 0, scoreOrange: 1 }],
		})
		expect(afterEnd.status).toBe(409)
		expect(await afterEnd.json()).toEqual({ message: MATCH_OVER })
	})

	it("needs a signed-in user and an existing match", async () => {
		const id = await startedTwoOnTwo()

		const anonymous = await apiRequest({
			path: `/api/live/${id}/swap-roles`,
			method: "POST",
			body: { side: "blue" },
		})
		const missing = await swap("missing", "blue")

		expect(anonymous.status).toBe(401)
		expect(missing.status).toBe(404)
	})

	it("keeps the starting positions and swaps once finished", async () => {
		const id = await startedTwoOnTwo()
		await goal(id, "orange")
		await swap(id, "blue")
		await setScore(id, 9, 1)
		await goal(id, "blue")

		const response = await apiRequest({ path: `/api/matches/${id}` })

		expect(await response.json()).toMatchObject({
			roleSwaps: [{ side: "blue", scoreBlue: 0, scoreOrange: 1 }],
			blue: [
				{ id: ids.Tereza, role: "defense" },
				{ id: ids.Ondra, role: "attack" },
			],
		})
	})

	it("refuses a swap once a side has its 10", async () => {
		const id = await startedTwoOnTwo()
		await setScore(id, 10, 4)

		const response = await swap(id, "blue")

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: MATCH_OVER })
		expect(await matchRow(id)).toMatchObject({ roleSwaps: [] })
	})

	it("swaps at 10:10, which an overtime plays on from", async () => {
		const id = await startedTwoOnTwo()
		await setScore(id, 10, 10)

		const response = await swap(id, "blue")

		expect(response.status).toBe(200)
		expect(await matchRow(id)).toMatchObject({
			roleSwaps: [{ side: "blue", scoreBlue: 10, scoreOrange: 10 }],
		})
	})

	it("pulls swap points down when a goal is undone", async () => {
		const untouched = await startedTwoOnTwo()
		await goal(untouched, "blue")
		await act(untouched, "undo-goal")
		await act(untouched, "pause")
		const id = await startedTwoOnTwo()
		await goal(id, "blue")
		await goal(id, "orange")
		await swap(id, "blue")
		await swap(id, "orange")

		const response = await act(id, "undo-goal")

		expect(await response.json()).toMatchObject({
			scoreBlue: 1,
			scoreOrange: 0,
			roleSwaps: [
				{ side: "blue", scoreBlue: 1, scoreOrange: 0 },
				{ side: "orange", scoreBlue: 1, scoreOrange: 0 },
			],
		})
		expect(await matchRow(untouched)).toMatchObject({ roleSwaps: [] })
	})

	it("pulls swap points down when a team's earlier goal is removed", async () => {
		const id = await startedTwoOnTwo()
		await goal(id, "blue")
		await goal(id, "orange")
		await swap(id, "blue")
		await goal(id, "blue")
		await swap(id, "orange")
		await goal(id, "blue")

		const response = await act(id, "remove-goal", { side: "orange" })

		expect(await response.json()).toMatchObject({
			scoreBlue: 3,
			scoreOrange: 0,
			goalLog: ["blue", "blue", "blue"],
			roleSwaps: [
				{ side: "blue", scoreBlue: 1, scoreOrange: 0 },
				{ side: "orange", scoreBlue: 2, scoreOrange: 0 },
			],
		})
		expect((await matchRow(id))!.roleSwaps).toEqual([
			{ side: "blue", scoreBlue: 1, scoreOrange: 0 },
			{ side: "orange", scoreBlue: 2, scoreOrange: 0 },
		])
	})
})

describe("who drives a live match", () => {
	const DRIVERS_ONLY =
		"Only its players, whoever started it or an admin can control this match."
	let player: { cookie: string; playerId: string }
	let outsider: { cookie: string; playerId: string }

	beforeAll(async () => {
		player = await signInMember({ adminCookie: admin.cookie, name: "Hráčka" })
		outsider = await signInMember({ adminCookie: admin.cookie, name: "Cizí" })
	})

	const actAs = (cookie: string, id: string, action: string, body?: unknown) =>
		apiRequest({
			path: `/api/live/${id}/${action}`,
			method: "POST",
			cookie,
			body,
		})

	it("refuses every control to a signed-in outsider", async () => {
		const id = await started({
			blue: [player.playerId, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
		})
		await goal(id, "blue")
		const before = (await matchRow(id))!

		const refused = [
			await actAs(outsider.cookie, id, "goal", { side: "blue" }),
			await actAs(outsider.cookie, id, "remove-goal", { side: "blue" }),
			await actAs(outsider.cookie, id, "swap-roles", { side: "blue" }),
			await actAs(outsider.cookie, id, "undo-goal"),
			await actAs(outsider.cookie, id, "pause"),
		]
		await act(id, "pause")
		refused.push(await actAs(outsider.cookie, id, "resume"))

		for (const response of refused) {
			expect(response.status).toBe(403)
			expect(await response.json()).toEqual({ message: DRIVERS_ONLY })
		}
		expect(await matchRow(id)).toMatchObject({
			status: "paused",
			scoreBlue: before.scoreBlue,
			goalLog: before.goalLog,
			roleSwaps: [],
		})
	})

	it("lets a player of the match and the one who started it drive it", async () => {
		const id = await started({
			cookie: outsider.cookie,
			blue: [player.playerId, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
		})

		const byPlayer = await actAs(player.cookie, id, "goal", { side: "blue" })
		const swapByPlayer = await actAs(player.cookie, id, "swap-roles", {
			side: "blue",
		})
		const byCreator = await actAs(outsider.cookie, id, "goal", {
			side: "orange",
		})

		expect(byPlayer.status).toBe(200)
		expect(swapByPlayer.status).toBe(200)
		expect(byCreator.status).toBe(200)
		expect(await matchRow(id)).toMatchObject({ scoreBlue: 1, scoreOrange: 1 })
	})

	it("answers 404 before the permission for a match that does not exist", async () => {
		const response = await actAs(outsider.cookie, "missing", "goal", {
			side: "blue",
		})

		expect(response.status).toBe(404)
	})
})

describe("taking back the winning goal", () => {
	const NOT_ANYMORE = "The winning goal can't be undone anymore."
	const REOPEN = { reopen: true }
	type LeaderboardBody = { rows: { playerId: string; played: number }[] }

	const playedBy = async (playerId: string) => {
		const response = await apiRequest({ path: "/api/leaderboard?mode=1v1" })
		const { rows } = await response.json<LeaderboardBody>()
		return rows.find((row) => row.playerId === playerId)?.played ?? 0
	}

	const finishedAt = async (scoreBlue: number, scoreOrange: number) => {
		const id = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await setScore(id, scoreBlue - 1, scoreOrange)
		await goal(id, "blue")
		return id
	}

	it("reopens the match it just finished, as live, and takes it out of the ratings", async () => {
		const playedBefore = await playedBy(ids.Tereza!)
		const id = await finishedAt(10, 5)
		const finished = (await matchRow(id))!
		expect(await playedBy(ids.Tereza!)).toBe(playedBefore + 1)

		const response = await act(id, "undo-goal", REOPEN)

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			id,
			status: "live",
			scoreBlue: 9,
			scoreOrange: 5,
			goalLog: finished.goalLog.slice(0, -1),
		})
		const row = (await matchRow(id))!
		expect(row).toMatchObject({
			status: "live",
			scoreBlue: 9,
			durationMs: null,
			version: finished.version + 1,
		})
		const segments = await segmentsOf(id)
		expect(segments.at(-1)).toMatchObject({ endedAt: null })
		expect(segments.filter((segment) => segment.endedAt === null)).toHaveLength(
			1,
		)
		const [created, reopened] = await changesOf(id)
		expect(created).toMatchObject({
			action: "create",
			revertedAt: expect.any(Number),
		})
		expect(reopened).toMatchObject({
			action: "reopen",
			summary: "Undone winning goal: Tereza 10:5 Ondra",
			actorUserId: admin.userId,
			before: { version: finished.version },
			after: {
				version: row.version,
				rows: { match: [{ status: "live", scoreBlue: 9 }] },
			},
		})
		expect(await playedBy(ids.Tereza!)).toBe(playedBefore)
		expect((await listLive()).running?.id).toBe(id)

		await goal(id, "blue")
		expect(await matchRow(id)).toMatchObject({
			status: "finished",
			scoreBlue: 10,
		})
		expect(await playedBy(ids.Tereza!)).toBe(playedBefore + 1)
	})

	it("takes back only the winning goal when two phones ask for it", async () => {
		const id = await finishedAt(10, 0)

		const first = await act(id, "undo-goal", REOPEN)
		const second = await act(id, "undo-goal", REOPEN)

		expect(first.status).toBe(200)
		expect(second.status).toBe(409)
		expect(await second.json()).toEqual({ message: NOT_ANYMORE })
		expect(await matchRow(id)).toMatchObject({
			status: "live",
			scoreBlue: 9,
			scoreOrange: 0,
		})
	})

	it("is never done by a plain undo, which only takes goals of a match in play", async () => {
		const id = await finishedAt(10, 1)

		const response = await act(id, "undo-goal")

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: MATCH_OVER })
		expect(await matchRow(id)).toMatchObject({
			status: "finished",
			scoreBlue: 10,
			scoreOrange: 1,
		})
	})

	it("cleans the swaps like any taken-back goal, so two that meet at the new score cancel", async () => {
		const id = await started({
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
		})
		await setScore(id, 9, 5)
		await goal(id, "blue")
		await db
			.update(match)
			.set({
				roleSwaps: [
					{ side: "orange", scoreBlue: 4, scoreOrange: 5 },
					{ side: "blue", scoreBlue: 9, scoreOrange: 5 },
					{ side: "blue", scoreBlue: 10, scoreOrange: 5 },
				],
			})
			.where(eq(match.id, id))

		const response = await act(id, "undo-goal", REOPEN)

		expect(response.status).toBe(200)
		expect(await matchRow(id)).toMatchObject({
			status: "live",
			roleSwaps: [{ side: "orange", scoreBlue: 4, scoreOrange: 5 }],
		})
	})

	it("can itself be undone in the history, which finishes the match again", async () => {
		const id = await finishedAt(10, 6)
		await act(id, "undo-goal", REOPEN)
		const reopened = (await changesOf(id)).at(-1)!

		const response = await apiRequest({
			path: `/api/history/${reopened.id}/undo`,
			method: "POST",
			cookie: admin.cookie,
		})

		expect(response.status).toBe(200)
		expect(await matchRow(id)).toMatchObject({
			status: "finished",
			scoreBlue: 10,
			scoreOrange: 6,
		})
		expect(
			(await segmentsOf(id)).every((segment) => segment.endedAt !== null),
		).toBe(true)
	})

	it("refuses once 10 minutes have passed since the finish", async () => {
		const id = await finishedAt(10, 3)
		await db
			.update(change)
			.set({ at: Date.now() - 11 * MINUTE_MS })
			.where(and(eq(change.entity, "match"), eq(change.entityId, id)))

		const response = await act(id, "undo-goal", REOPEN)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: NOT_ANYMORE })
		expect(await matchRow(id)).toMatchObject({ status: "finished" })
	})

	it("refuses once the finished match was edited", async () => {
		const id = await finishedAt(10, 2)
		const { version } = (await matchRow(id))!
		const edited = await apiRequest({
			path: `/api/matches/${id}`,
			method: "PATCH",
			cookie: admin.cookie,
			body: { durationMinutes: 12, version },
		})
		expect(edited.status).toBe(200)

		const response = await act(id, "undo-goal", REOPEN)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: NOT_ANYMORE })
		expect(await matchRow(id)).toMatchObject({ status: "finished" })
	})

	it("refuses a match recorded as a final score", async () => {
		const recorded = await apiRequest({
			path: "/api/matches",
			method: "POST",
			cookie: admin.cookie,
			body: {
				mode: "1v1",
				blue: [ids.Tereza],
				orange: [ids.Ondra],
				scoreBlue: 10,
				scoreOrange: 1,
			},
		})
		const { id } = await recorded.json<{ id: string }>()

		const response = await act(id, "undo-goal", REOPEN)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: NOT_ANYMORE })
	})

	it("refuses a tournament match another tournament match already follows", async () => {
		const tournament = await apiRequest({
			path: "/api/tournaments",
			method: "POST",
			cookie: admin.cookie,
			body: {
				name: "Vánoční",
				format: "round_robin",
				mode: "1v1",
				entrants: [
					{ players: [ids.Tereza] },
					{ players: [ids.Ondra] },
					{ players: [ids.Filip] },
				],
			},
		})
		const { id: tournamentId } = await tournament.json<{ id: string }>()
		const inTournament = async (blue: string, orange: string) => {
			const response = await apiRequest({
				path: "/api/live",
				method: "POST",
				cookie: admin.cookie,
				body: { mode: "1v1", blue: [blue], orange: [orange], tournamentId },
			})
			if (response.status !== 201) throw new Error(await response.text())
			return (await response.json<{ id: string }>()).id
		}
		const first = await inTournament(ids.Tereza!, ids.Ondra!)
		await setScore(first, 9, 4)
		await goal(first, "blue")
		const alone = await act(first, "undo-goal", REOPEN)
		expect(alone.status).toBe(200)
		expect(await matchRow(first)).toMatchObject({ tournamentId })
		await goal(first, "blue")
		await inTournament(ids.Tereza!, ids.Filip!)

		const response = await act(first, "undo-goal", REOPEN)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "Another match in the tournament already follows this one.",
		})
		expect(await matchRow(first)).toMatchObject({ status: "finished" })
	})
})

describe("a tournament match", () => {
	it("is opened again by its pairing, never by a match outside it", async () => {
		const created = await apiRequest({
			path: "/api/tournaments",
			method: "POST",
			cookie: admin.cookie,
			body: {
				name: "Zimní pohár",
				format: "knockout",
				mode: "1v1",
				entrants: [{ players: [ids.Filip] }, { players: [ids.Adam] }],
			},
		})
		const { id: tournamentId } = await created.json<{ id: string }>()
		const loose = await started({ blue: [ids.Filip!], orange: [ids.Adam!] })
		const play = async () => {
			const response = await apiRequest({
				path: "/api/live",
				method: "POST",
				cookie: admin.cookie,
				body: {
					mode: "1v1",
					blue: [ids.Filip],
					orange: [ids.Adam],
					tournamentId,
				},
			})
			return (await response.json<LiveBody>()).id
		}

		const first = await play()

		expect(first).not.toBe(loose)
		expect(await matchRow(loose)).toMatchObject({ status: "paused" })
		expect(await play()).toBe(first)
		expect(await started({ blue: [ids.Filip!], orange: [ids.Adam!] })).not.toBe(
			first,
		)
	})

	it("names its tournament, until the tournament is deleted", async () => {
		const created = await apiRequest({
			path: "/api/tournaments",
			method: "POST",
			cookie: admin.cookie,
			body: {
				name: "Jarní pohár",
				format: "knockout",
				mode: "1v1",
				entrants: [{ players: [ids.Filip] }, { players: [ids.Adam] }],
			},
		})
		const { id: tournamentId } = await created.json<{ id: string }>()
		const startedIn = await apiRequest({
			path: "/api/live",
			method: "POST",
			cookie: admin.cookie,
			body: {
				mode: "1v1",
				blue: [ids.Filip],
				orange: [ids.Adam],
				tournamentId,
			},
		})
		const loose = await started({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		expect(startedIn.status).toBe(201)
		const { id } = await startedIn.json<{ id: string }>()
		const read = await apiRequest({ path: `/api/live/${id}` })
		expect(await read.json()).toMatchObject({
			tournament: { id: tournamentId, name: "Jarní pohár" },
		})
		const looseRead = await apiRequest({ path: `/api/live/${loose}` })
		expect(await looseRead.json()).toMatchObject({ tournament: null })

		await apiRequest({
			path: `/api/tournaments/${tournamentId}`,
			method: "DELETE",
			cookie: admin.cookie,
		})
		const afterDelete = await apiRequest({ path: `/api/live/${id}` })
		expect(await afterDelete.json()).toMatchObject({ tournament: null })
	})
})

describe("the ELO change at the end", () => {
	type RatingRow = {
		playerId: string
		before: number
		after: number
		change: number
	}
	type Rated = LiveBody & { ratingChanges: RatingRow[] | null }
	type LeaderboardBody = { rows: { playerId: string; rating: number }[] }

	const players: Record<string, string> = {}

	const read = async (id: string) =>
		(await apiRequest({ path: `/api/live/${id}` })).json<Rated>()

	const ratingIn = async (mode: string, playerId: string) => {
		const response = await apiRequest({ path: `/api/leaderboard?mode=${mode}` })
		const { rows } = await response.json<LeaderboardBody>()
		return rows.find((row) => row.playerId === playerId)?.rating
	}

	beforeAll(async () => {
		for (const name of ["Ema", "Jirka", "Klára", "Lukáš"]) {
			const response = await apiRequest({
				path: "/api/players",
				method: "POST",
				cookie: admin.cookie,
				body: { name },
			})
			players[name] = (await response.json<{ id: string }>()).id
		}
	})

	it("is null while the match is played and filled once it is won", async () => {
		const id = await started({
			blue: [players.Ema!],
			orange: [players.Jirka!],
		})
		await setScore(id, 9, 0)

		expect((await read(id)).ratingChanges).toBeNull()
		expect((await listLive()).running).toMatchObject({
			id,
			ratingChanges: null,
		})
		const response = await goal(id, "blue")

		const finished = await response.json<Rated>()
		expect(finished.status).toBe("finished")
		// Two new players each expect 0.5, so 10:0 moves 32 × ln 11 / 2.
		const change = Math.round(16 * Math.log(11))
		expect(finished.ratingChanges).toEqual([
			{
				playerId: players.Ema,
				before: 1000,
				after: 1000 + change,
				change,
			},
			{
				playerId: players.Jirka,
				before: 1000,
				after: 1000 - change,
				change: -change,
			},
		])
		expect((await read(id)).ratingChanges).toEqual(finished.ratingChanges)
		for (const row of finished.ratingChanges!) {
			expect(row.after).toBe(await ratingIn("1v1", row.playerId))
		}
	})

	it("is null again once the winning goal is taken back", async () => {
		const id = await started({
			blue: [players.Ema!],
			orange: [players.Jirka!],
		})
		await setScore(id, 0, 9)
		await goal(id, "orange")
		expect((await read(id)).ratingChanges).not.toBeNull()

		const response = await act(id, "undo-goal", { reopen: true })

		expect(await response.json()).toMatchObject({
			status: "live",
			ratingChanges: null,
		})
	})

	it("lists a pair in the positions they finished in, each with the side's change", async () => {
		const id = await started({
			blue: [players.Ema!, players.Jirka!],
			orange: [players.Klára!, players.Lukáš!],
		})
		await act(id, "swap-roles", { side: "orange" })
		await setScore(id, 3, 9)
		await goal(id, "orange")

		const { orange, ratingChanges } = await read(id)

		expect(orange.map((seat) => seat.id)).toEqual([
			players.Lukáš,
			players.Klára,
		])
		expect(ratingChanges!.map((row) => row.playerId)).toEqual([
			players.Ema,
			players.Jirka,
			players.Lukáš,
			players.Klára,
		])
		const [ema, jirka, lukas, klara] = ratingChanges!
		expect(jirka!.change).toBe(ema!.change)
		expect(klara!.change).toBe(lukas!.change)
		expect(lukas!.change).toBe(-ema!.change)
		expect(lukas!.change).toBeGreaterThan(0)
		for (const row of ratingChanges!) {
			expect(row.after - row.before).toBe(row.change)
			expect(row.after).toBe(await ratingIn("2v2", row.playerId))
		}
	})
})
