import { env } from "cloudflare:workers"
import { and, eq } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
	signInMember,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import {
	change,
	entrant,
	match,
	matchPlayer,
	matchSegment,
	tournament,
} from "../db/schema"
import {
	DATE_IN_FUTURE,
	DATE_INVALID,
	DATE_TOO_OLD,
	DURATION_TOO_LONG,
	EARLIEST_PLAYED_AT,
} from "../domain/played-at"
import { MAX_ROLE_SWAPS } from "../domain/role-swaps"

type Side = "blue" | "orange"
type Seat = { id: string; name: string; role: "defense" | "attack" | null }
type RoleSwap = { side: Side; scoreBlue: number; scoreOrange: number }

type MatchBody = {
	id: string
	mode: "1v1" | "2v2" | "2v1"
	scoreBlue: number
	scoreOrange: number
	playedAt: number
	createdAt: number
	durationMs: number | null
	tournamentId: string | null
	version: number
	blue: Seat[]
	orange: Seat[]
	roleSwaps: RoleSwap[]
	edited: boolean
}

type RecordParams = {
	mode?: string
	blue: string[]
	orange: string[]
	scoreBlue?: number
	scoreOrange?: number
	playedAt?: number
	durationMinutes?: number
	tournamentId?: string
	blueEntrantId?: string
	orangeEntrantId?: string
	roleSwaps?: RoleSwap[]
	cookie?: string
}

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

const recordMatch = ({
	mode,
	blue,
	orange,
	scoreBlue = 10,
	scoreOrange = 7,
	cookie = admin.cookie,
	...rest
}: RecordParams) =>
	apiRequest({
		path: "/api/matches",
		method: "POST",
		cookie,
		body: {
			mode: mode ?? (blue.length === 2 ? "2v2" : "1v1"),
			blue,
			orange,
			scoreBlue,
			scoreOrange,
			...rest,
		},
	})

const recorded = async (params: RecordParams) => {
	const response = await recordMatch(params)
	if (response.status !== 201) throw new Error(await response.text())
	const { id } = await response.json<{ id: string }>()
	return id
}

const getMatch = (id: string) => apiRequest({ path: `/api/matches/${id}` })

const listMatches = async (query = "") => {
	const response = await apiRequest({ path: `/api/matches${query}` })
	return response.json<MatchBody[]>()
}

const editMatch = (id: string, body: Record<string, unknown>) =>
	apiRequest({
		path: `/api/matches/${id}`,
		method: "PATCH",
		cookie: admin.cookie,
		body,
	})

const changesOf = (id: string) =>
	db
		.select()
		.from(change)
		.where(and(eq(change.entity, "match"), eq(change.entityId, id)))
		.orderBy(change.at)

describe("record", () => {
	it("records a 2v1 with the pair on either side", async () => {
		const pairBlue = await recorded({
			mode: "2v1",
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!],
		})
		const pairOrange = await recorded({
			mode: "2v1",
			blue: [ids.Tereza!],
			orange: [ids.Ondra!, ids.Filip!],
		})

		expect(await (await getMatch(pairBlue)).json()).toMatchObject({
			mode: "2v1",
			orange: [{ id: ids.Filip }],
		})
		expect(await (await getMatch(pairOrange)).json()).toMatchObject({
			mode: "2v1",
			blue: [{ id: ids.Tereza }],
		})
	})

	it("refuses a 2v1 of two players a side", async () => {
		const response = await recordMatch({
			mode: "2v1",
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
		})

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({
			message: "A 2v1 match has one player against two.",
		})
	})

	it("needs a signed-in user", async () => {
		const response = await recordMatch({
			blue: [ids.Tereza!],
			orange: [ids.Ondra!],
			cookie: "",
		})

		expect(response.status).toBe(401)
	})

	it("refuses 10:9 and 10:10, as a match is won by 2 goals", async () => {
		for (const scoreOrange of [9, 10]) {
			const response = await recordMatch({
				blue: [ids.Tereza!],
				orange: [ids.Ondra!],
				scoreBlue: 10,
				scoreOrange,
			})

			expect(response.status).toBe(400)
			expect(await response.json()).toEqual({
				message: "You have to win by 2 goals.",
			})
		}
	})

	it("records an overtime past 10, won by 2", async () => {
		const id = await recorded({
			blue: [ids.Tereza!],
			orange: [ids.Ondra!],
			scoreBlue: 28,
			scoreOrange: 30,
		})

		expect(await (await getMatch(id)).json()).toMatchObject({
			scoreBlue: 28,
			scoreOrange: 30,
		})
	})

	it("refuses a 2v2 lineup of three players", async () => {
		const response = await apiRequest({
			path: "/api/matches",
			method: "POST",
			cookie: admin.cookie,
			body: {
				mode: "2v2",
				blue: [ids.Tereza, ids.Ondra],
				orange: [ids.Filip],
				scoreBlue: 10,
				scoreOrange: 7,
			},
		})

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({
			message: "A 2v2 match has two players per team.",
		})
	})

	it("refuses a hidden player in a new match but keeps editing an old one", async () => {
		const created = await apiRequest({
			path: "/api/players",
			method: "POST",
			cookie: admin.cookie,
			body: { name: "Skrytý Hráč" },
		})
		const { id: hidden } = await created.json<{ id: string }>()
		const old = await recorded({ blue: [hidden], orange: [ids.Ondra!] })
		await apiRequest({
			path: `/api/players/${hidden}`,
			method: "DELETE",
			cookie: admin.cookie,
		})

		const fresh = await recordMatch({ blue: [hidden], orange: [ids.Adam!] })
		const live = await apiRequest({
			path: "/api/live",
			method: "POST",
			cookie: admin.cookie,
			body: { mode: "1v1", blue: [hidden], orange: [ids.Adam] },
		})
		const edited = await editMatch(old, { scoreOrange: 8, version: 1 })
		const joined = await editMatch(old, {
			blue: [ids.Filip],
			orange: [hidden],
			version: 2,
		})
		const other = await recorded({ blue: [ids.Tereza!], orange: [ids.Adam!] })
		const seated = await editMatch(other, { blue: [hidden], version: 1 })

		expect(fresh.status).toBe(409)
		expect(await fresh.json()).toEqual({ message: "This player is hidden." })
		expect(live.status).toBe(409)
		expect(await live.json()).toEqual({ message: "This player is hidden." })
		expect(edited.status).toBe(200)
		expect(joined.status).toBe(200)
		expect(seated.status).toBe(409)
	})

	it("refuses a player who does not exist", async () => {
		const response = await recordMatch({
			blue: [ids.Tereza!],
			orange: ["nobody"],
		})

		expect(response.status).toBe(404)
		expect(await response.json()).toEqual({
			message: "This player doesn't exist.",
		})
	})

	it("refuses a body that is not a match", async () => {
		const response = await apiRequest({
			path: "/api/matches",
			method: "POST",
			cookie: admin.cookie,
			body: { mode: "3v3" },
		})

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({ message: "Invalid request." })
	})

	it("stores a finished match without segments and logs it by first names", async () => {
		const before = Date.now()

		const response = await recordMatch({
			blue: [ids.Tereza!],
			orange: [ids.Ondra!],
		})

		expect(response.status).toBe(201)
		const { id } = await response.json<{ id: string }>()
		const row = await db.select().from(match).where(eq(match.id, id)).get()
		expect(row).toMatchObject({
			status: "finished",
			scoreBlue: 10,
			scoreOrange: 7,
			durationMs: null,
			createdBy: admin.userId,
			version: 1,
		})
		expect(row!.playedAt).toBeGreaterThanOrEqual(before)
		expect(
			await db.select().from(matchSegment).where(eq(matchSegment.matchId, id)),
		).toEqual([])
		expect(await changesOf(id)).toMatchObject([
			{
				action: "create",
				summary: "Recorded match Tereza 10:7 Ondra",
				before: null,
				after: { entity: "match", version: 1 },
			},
		])
	})

	it("joins a 2v2 team's first names with &", async () => {
		const id = await recorded({
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
		})

		const [logged] = await changesOf(id)
		expect(logged!.summary).toBe(
			"Recorded match Tereza & Ondra 10:7 Filip & Adam",
		)
		expect(
			await db
				.select({
					side: matchPlayer.side,
					position: matchPlayer.position,
					playerId: matchPlayer.playerId,
				})
				.from(matchPlayer)
				.where(eq(matchPlayer.matchId, id))
				.orderBy(matchPlayer.side, matchPlayer.position),
		).toEqual([
			{ side: "blue", position: 0, playerId: ids.Tereza },
			{ side: "blue", position: 1, playerId: ids.Ondra },
			{ side: "orange", position: 0, playerId: ids.Filip },
			{ side: "orange", position: 1, playerId: ids.Adam },
		])
	})

	it("turns a typed length in minutes into milliseconds", async () => {
		const timed = await recorded({
			blue: [ids.Filip!],
			orange: [ids.Adam!],
			durationMinutes: 6,
		})
		const untimed = await recorded({ blue: [ids.Filip!], orange: [ids.Adam!] })

		expect(await (await getMatch(timed)).json()).toMatchObject({
			durationMs: 360_000,
		})
		expect(await (await getMatch(untimed)).json()).toMatchObject({
			durationMs: null,
		})
	})

	it("stores a tournament's entrants and refuses one it does not have", async () => {
		const [cup] = await db
			.insert(tournament)
			.values({
				name: "Pohár",
				format: "round_robin",
				mode: "1v1",
				createdBy: admin.userId,
			})
			.returning()
		const [blueEntrant, orangeEntrant] = await db
			.insert(entrant)
			.values([
				{ tournamentId: cup!.id, playerAId: ids.Filip!, seed: 1 },
				{ tournamentId: cup!.id, playerAId: ids.Adam!, seed: 2 },
			])
			.returning()

		const stored = await recorded({
			blue: [ids.Filip!],
			orange: [ids.Adam!],
			tournamentId: cup!.id,
			blueEntrantId: blueEntrant!.id,
			orangeEntrantId: orangeEntrant!.id,
		})
		const refused = await recordMatch({
			blue: [ids.Filip!],
			orange: [ids.Adam!],
			tournamentId: cup!.id,
			blueEntrantId: "someone-else",
		})

		expect(await (await getMatch(stored)).json()).toMatchObject({
			tournamentId: cup!.id,
		})
		expect(refused.status).toBe(404)
		expect(await refused.json()).toEqual({
			message: "This tournament doesn't exist.",
		})
	})

	it("keeps a given playedAt", async () => {
		const id = await recorded({
			blue: [ids.Filip!],
			orange: [ids.Adam!],
			playedAt: 1_700_000_000_000,
		})

		expect(await (await getMatch(id)).json()).toMatchObject({
			playedAt: 1_700_000_000_000,
		})
	})
})

describe("when it was played", () => {
	const DAY = 24 * 60 * 60 * 1000
	let member: { cookie: string; userId: string; playerId: string }

	beforeAll(async () => {
		member = await signInMember({ adminCookie: admin.cookie, name: "Dana" })
	})

	const recordAs = (cookie: string, rest: Partial<RecordParams>) =>
		recordMatch({ blue: [ids.Tereza!], orange: [ids.Ondra!], cookie, ...rest })

	it("refuses a member's date older than 7 days, in the future or off the calendar", async () => {
		for (const [playedAt, message] of [
			[Date.now() - 8 * DAY, DATE_TOO_OLD],
			[Date.now() + DAY, DATE_IN_FUTURE],
			[9e15, DATE_IN_FUTURE],
			[1_000, DATE_INVALID],
		] as const) {
			const response = await recordAs(member.cookie, { playedAt })

			expect(response.status).toBe(400)
			expect(await response.json()).toEqual({ message })
		}
	})

	it("takes a member's match from a few minutes ago", async () => {
		const playedAt = Date.now() - 3 * 60_000

		const response = await recordAs(member.cookie, { playedAt })

		expect(response.status).toBe(201)
		const { id } = await response.json<{ id: string }>()
		expect(await (await getMatch(id)).json()).toMatchObject({ playedAt })
	})

	it("lets the admin log a match from a month ago, but not from the future", async () => {
		const old = await recordAs(admin.cookie, {
			playedAt: Date.now() - 30 * DAY,
		})
		const ahead = await recordAs(admin.cookie, { playedAt: Date.now() + DAY })

		expect(old.status).toBe(201)
		expect(ahead.status).toBe(400)
		expect(await ahead.json()).toEqual({ message: DATE_IN_FUTURE })
	})

	it("checks a new date on edit only when one is sent", async () => {
		const id = await recorded({
			blue: [ids.Tereza!],
			orange: [ids.Ondra!],
			cookie: member.cookie,
		})
		const edit = (body: Record<string, unknown>) =>
			apiRequest({
				path: `/api/matches/${id}`,
				method: "PATCH",
				cookie: member.cookie,
				body,
			})

		const tooOld = await edit({ playedAt: Date.now() - 8 * DAY, version: 1 })
		const lastNight = await edit({
			playedAt: Date.now() - 20 * 60 * 60 * 1000,
			version: 1,
		})
		const scoreOnly = await edit({ scoreOrange: 3, version: 2 })

		expect(tooOld.status).toBe(400)
		expect(await tooOld.json()).toEqual({ message: DATE_TOO_OLD })
		expect(lastNight.status).toBe(200)
		expect(scoreOnly.status).toBe(200)
	})

	it("refuses a length over 180 minutes when logged and when edited", async () => {
		const logged = await recordAs(admin.cookie, { durationMinutes: 181 })
		const id = await recorded({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		const edited = await editMatch(id, { durationMinutes: 181, version: 1 })
		const longest = await editMatch(id, { durationMinutes: 180, version: 1 })

		for (const response of [logged, edited]) {
			expect(response.status).toBe(400)
			expect(await response.json()).toEqual({ message: DURATION_TOO_LONG })
		}
		expect(longest.status).toBe(200)
	})
})

describe("edit", () => {
	it("turns a 2v2 into a 2v1 together with a lineup that fits", async () => {
		const id = await recorded({
			blue: [ids.Tereza!, ids.Filip!],
			orange: [ids.Ondra!, ids.Adam!],
		})

		const response = await editMatch(id, {
			mode: "2v1",
			orange: [ids.Ondra],
			version: 1,
		})

		expect(response.status).toBe(200)
		const edited = await (await getMatch(id)).json<MatchBody>()
		expect(edited.mode).toBe("2v1")
		expect(edited.orange.map((seat) => seat.id)).toEqual([ids.Ondra])
	})

	it("turns a 1v1 into a 2v2 together with a lineup that fits", async () => {
		const id = await recorded({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		const response = await editMatch(id, {
			mode: "2v2",
			blue: [ids.Tereza, ids.Filip],
			orange: [ids.Ondra, ids.Adam],
			version: 1,
		})

		expect(response.status).toBe(200)
		const edited = await (await getMatch(id)).json<MatchBody>()
		expect(edited).toMatchObject({ mode: "2v2", version: 2 })
		expect(edited.blue.map((seat) => seat.id)).toEqual([ids.Tereza, ids.Filip])
		const [, logged] = await changesOf(id)
		expect(logged!.summary).toBe(
			"Edited match Tereza & Filip 10:7 Ondra & Adam (new lineup)",
		)
	})

	it("turns a 2v2 back into a 1v1", async () => {
		const id = await recorded({
			blue: [ids.Tereza!, ids.Filip!],
			orange: [ids.Ondra!, ids.Adam!],
		})

		const response = await editMatch(id, {
			mode: "1v1",
			blue: [ids.Tereza],
			orange: [ids.Ondra],
			version: 1,
		})

		expect(response.status).toBe(200)
		expect(await (await getMatch(id)).json()).toMatchObject({
			mode: "1v1",
			blue: [{ id: ids.Tereza }],
			orange: [{ id: ids.Ondra }],
		})
	})

	it("refuses a mode change whose lineup does not fit it", async () => {
		const id = await recorded({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		const response = await editMatch(id, { mode: "2v2", version: 1 })

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({
			message: "A 2v2 match has two players per team.",
		})
		expect(await (await getMatch(id)).json()).toMatchObject({ mode: "1v1" })
	})

	it("logs a score edit with both versions", async () => {
		const id = await recorded({
			blue: [ids.Tereza!],
			orange: [ids.Ondra!],
			scoreOrange: 6,
		})

		const response = await editMatch(id, { scoreOrange: 7, version: 1 })

		expect(response.status).toBe(200)
		expect(await response.json()).toEqual({ id, version: 2 })
		const [, edited] = await changesOf(id)
		expect(edited).toMatchObject({
			action: "update",
			summary: "Edited match Tereza 10:7 Ondra (10:6 → 10:7)",
			before: {
				version: 1,
				rows: { match: [{ scoreOrange: 6 }] },
			},
			after: {
				version: 2,
				rows: { match: [{ scoreOrange: 7 }] },
			},
		})
		expect(await (await getMatch(id)).json()).toMatchObject({
			scoreOrange: 7,
			version: 2,
			edited: true,
		})
	})

	it("refuses a stale version", async () => {
		const id = await recorded({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await editMatch(id, { scoreOrange: 8, version: 1 })

		const response = await editMatch(id, { scoreOrange: 9, version: 1 })

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "Someone changed this in the meantime.",
		})
		expect(await (await getMatch(id)).json()).toMatchObject({
			scoreOrange: 8,
			version: 2,
		})
	})

	it("checks the edited score against the win-by-2 rule", async () => {
		const id = await recorded({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		const response = await editMatch(id, { scoreOrange: 9, version: 1 })

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({
			message: "You have to win by 2 goals.",
		})
	})

	it("keeps a 10:9 from before the win-by-2 rule when an edit leaves the score alone", async () => {
		const id = await recorded({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await db.update(match).set({ scoreOrange: 9 }).where(eq(match.id, id))

		const response = await editMatch(id, { durationMinutes: 6, version: 1 })

		expect(response.status).toBe(200)
		expect(await (await getMatch(id)).json()).toMatchObject({
			scoreBlue: 10,
			scoreOrange: 9,
			durationMs: 360_000,
		})
	})

	it("changes the lineup, the length and clears it again", async () => {
		const id = await recorded({
			blue: [ids.Tereza!],
			orange: [ids.Ondra!],
			durationMinutes: 5,
		})

		await editMatch(id, {
			blue: [ids.Ondra],
			orange: [ids.Filip],
			durationMinutes: 7,
			version: 1,
		})
		const edited = await (await getMatch(id)).json<MatchBody>()
		await editMatch(id, { durationMinutes: null, version: 2 })
		const cleared = await (await getMatch(id)).json<MatchBody>()

		expect(edited).toMatchObject({
			blue: [{ id: ids.Ondra, name: "Ondra" }],
			orange: [{ id: ids.Filip, name: "Filip Malý" }],
			durationMs: 420_000,
		})
		expect(cleared.durationMs).toBeNull()
	})

	it("drops the edited mark once the only edit is undone", async () => {
		const id = await recorded({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		await editMatch(id, { scoreOrange: 3, version: 1 })
		const edited = await (await getMatch(id)).json<MatchBody>()
		const [update] = (await changesOf(id)).filter(
			(row) => row.action === "update",
		)

		const undone = await apiRequest({
			path: `/api/history/${update!.id}/undo`,
			method: "POST",
			cookie: admin.cookie,
		})

		expect(edited.edited).toBe(true)
		expect(undone.status).toBe(200)
		expect(await (await getMatch(id)).json()).toMatchObject({
			scoreOrange: 7,
			edited: false,
		})
	})

	it("answers 404 for a match that does not exist", async () => {
		const response = await editMatch("missing", { scoreOrange: 1, version: 1 })

		expect(response.status).toBe(404)
		expect(await response.json()).toEqual({
			message: "This match doesn't exist.",
		})
	})
})

describe("2v1 and tournaments", () => {
	const NOT_IN_TOURNAMENT = "A 2v1 match can't be in a tournament."

	const createCup = async () => {
		const [cup] = await db
			.insert(tournament)
			.values({
				name: "Dvojice",
				format: "round_robin",
				mode: "2v2",
				createdBy: admin.userId,
			})
			.returning()
		await db.insert(entrant).values([
			{
				tournamentId: cup!.id,
				playerAId: ids.Tereza!,
				playerBId: ids.Ondra!,
				seed: 1,
			},
			{
				tournamentId: cup!.id,
				playerAId: ids.Filip!,
				playerBId: ids.Adam!,
				seed: 2,
			},
		])
		return cup!.id
	}

	it("refuses a 2v1 in a tournament", async () => {
		const tournamentId = await createCup()

		const response = await recordMatch({
			mode: "2v1",
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!],
			tournamentId,
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: NOT_IN_TOURNAMENT })
	})

	it("refuses starting a live 2v1 in a tournament", async () => {
		const tournamentId = await createCup()

		const response = await apiRequest({
			path: "/api/live",
			method: "POST",
			cookie: admin.cookie,
			body: {
				mode: "2v1",
				blue: [ids.Tereza, ids.Ondra],
				orange: [ids.Filip],
				tournamentId,
			},
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: NOT_IN_TOURNAMENT })
	})

	it("refuses turning a tournament match into 2v1 while it stays in the tournament", async () => {
		const tournamentId = await createCup()
		const id = await recorded({
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
			tournamentId,
		})

		const response = await editMatch(id, {
			mode: "2v1",
			orange: [ids.Filip],
			version: 1,
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: NOT_IN_TOURNAMENT })
		expect(await (await getMatch(id)).json()).toMatchObject({
			mode: "2v2",
			tournamentId,
		})
	})

	it("treats a deleted tournament as none once the lineup changes", async () => {
		const tournamentId = await createCup()
		const id = await recorded({
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
			tournamentId,
		})
		const deleted = await apiRequest({
			path: `/api/tournaments/${tournamentId}`,
			method: "DELETE",
			cookie: admin.cookie,
		})
		expect(deleted.status).toBe(200)

		const scoreOnly = await editMatch(id, { scoreOrange: 3, version: 1 })
		const afterScore = await db
			.select()
			.from(match)
			.where(eq(match.id, id))
			.get()
		const lineup = await editMatch(id, {
			blue: [ids.Tereza, ids.Filip],
			orange: [ids.Ondra, ids.Adam],
			version: 2,
		})

		expect(scoreOnly.status).toBe(200)
		expect(afterScore).toMatchObject({ tournamentId })
		expect(lineup.status).toBe(200)
		expect(
			await db.select().from(match).where(eq(match.id, id)).get(),
		).toMatchObject({
			tournamentId: null,
			stage: null,
			blueEntrantId: null,
			orangeEntrantId: null,
		})
	})

	it("takes a match out of its tournament when it becomes 2v1", async () => {
		const tournamentId = await createCup()
		const id = await recorded({
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
			tournamentId,
		})

		const response = await editMatch(id, {
			mode: "2v1",
			orange: [ids.Filip],
			tournamentId: null,
			version: 1,
		})

		expect(response.status).toBe(200)
		expect(await (await getMatch(id)).json()).toMatchObject({
			mode: "2v1",
			tournamentId: null,
		})
	})

	it("brings a deleted 2v1 back with undo", async () => {
		const id = await recorded({
			mode: "2v1",
			blue: [ids.Adam!],
			orange: [ids.Tereza!, ids.Ondra!],
		})
		const deleted = await apiRequest({
			path: `/api/matches/${id}`,
			method: "DELETE",
			cookie: admin.cookie,
		})
		const { changeId } = await deleted.json<{ changeId: string }>()

		const undone = await apiRequest({
			path: `/api/history/${changeId}/undo`,
			method: "POST",
			cookie: admin.cookie,
		})

		expect(undone.status).toBe(200)
		const restored = await getMatch(id)
		expect(restored.status).toBe(200)
		expect(await restored.json()).toMatchObject({ mode: "2v1" })
	})
})

describe("delete", () => {
	it("removes the match from the list and logs it", async () => {
		const id = await recorded({
			blue: [ids.Adam!],
			orange: [ids.Tereza!],
			scoreBlue: 4,
			scoreOrange: 10,
		})

		const response = await apiRequest({
			path: `/api/matches/${id}`,
			method: "DELETE",
			cookie: admin.cookie,
		})

		expect(response.status).toBe(200)
		const { changeId } = await response.json<{ changeId: string }>()
		expect(
			await db.select().from(change).where(eq(change.id, changeId)).get(),
		).toMatchObject({
			entity: "match",
			entityId: id,
			action: "delete",
			summary: "Deleted match Adam 4:10 Tereza",
			before: { version: 1 },
			after: { version: 2 },
		})
		expect((await listMatches()).map((listed) => listed.id)).not.toContain(id)
		expect((await getMatch(id)).status).toBe(404)
		expect(
			await db.select().from(match).where(eq(match.id, id)).get(),
		).toMatchObject({ deletedAt: expect.any(Number), version: 2 })
	})
})

describe("list", () => {
	it("lists only tournament matches for ?tournament=any", async () => {
		const cup = await apiRequest({
			path: "/api/tournaments",
			method: "POST",
			cookie: admin.cookie,
			body: {
				name: "Filtr",
				format: "round_robin",
				mode: "1v1",
				entrants: [{ players: [ids.Tereza] }, { players: [ids.Ondra] }],
			},
		})
		const { id: tournamentId } = await cup.json<{ id: string }>()
		const inCup = await recorded({
			blue: [ids.Tereza!],
			orange: [ids.Ondra!],
			tournamentId,
		})
		const loose = await recorded({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		const listed = await listMatches("?tournament=any")

		expect(listed.map((found) => found.id)).toContain(inCup)
		expect(listed.map((found) => found.id)).not.toContain(loose)
		expect(listed.every((found) => found.tournamentId !== null)).toBe(true)
	})

	it("pages matches that share a time without skipping any", async () => {
		const at = Date.now()
		const tied: string[] = []
		for (let index = 0; index < 52; index++) {
			tied.push(
				await recorded({
					blue: [ids.Adam!],
					orange: [ids.Filip!],
					playedAt: at,
				}),
			)
		}

		const first = await listMatches()
		const last = first.at(-1)!
		const next = await listMatches(
			`?before=${last.playedAt}&beforeCreatedAt=${last.createdAt}&beforeId=${last.id}`,
		)

		const seen = [...first, ...next]
			.map((listed) => listed.id)
			.filter((id) => tied.includes(id))
		expect(first).toHaveLength(50)
		expect(seen.toSorted()).toEqual(tied.toSorted())
	})

	it("rates and lists matches logged with the same time in the order they were entered", async () => {
		const at = Date.now()
		const entered: string[] = []
		for (let index = 0; index < 3; index++) {
			entered.push(
				await recorded({
					blue: [ids.Adam!],
					orange: [ids.Filip!],
					playedAt: at,
				}),
			)
			// Each gets its own entry time, as when they are logged one by one.
			await new Promise((resolve) => setTimeout(resolve, 2))
		}

		const listed = (await listMatches())
			.map(({ id }) => id)
			.filter((id) => entered.includes(id))
		const history = await (
			await apiRequest({ path: "/api/elo-history?mode=1v1" })
		).json<{ points: { playerId: string; matchId: string }[] }>()
		const rated = history.points
			.filter(
				(point) =>
					point.playerId === ids.Adam && entered.includes(point.matchId),
			)
			.map((point) => point.matchId)

		expect(listed).toEqual(entered.toReversed())
		expect(rated).toEqual(entered)
	})

	it("lists only 2v1 matches for ?mode=2v1", async () => {
		const handicap = await recorded({
			mode: "2v1",
			blue: [ids.Adam!],
			orange: [ids.Tereza!, ids.Ondra!],
		})

		const listed = await listMatches("?mode=2v1")

		expect(listed.map((found) => found.id)).toContain(handicap)
		expect(listed.every((found) => found.mode === "2v1")).toBe(true)
	})

	it("lists finished matches newest first, by mode and page", async () => {
		const older = await recorded({
			blue: [ids.Adam!],
			orange: [ids.Filip!],
			playedAt: EARLIEST_PLAYED_AT + 1_000,
		})
		const newer = await recorded({
			blue: [ids.Tereza!, ids.Ondra!],
			orange: [ids.Filip!, ids.Adam!],
			playedAt: EARLIEST_PLAYED_AT + 2_000,
		})
		await db.insert(match).values({
			id: "live-1",
			mode: "1v1",
			status: "live",
			playedAt: 3_000,
			createdBy: admin.userId,
			updatedAt: 3_000,
		})

		const all = await listMatches()
		const page = await listMatches(`?before=${EARLIEST_PLAYED_AT + 2_000}`)
		const doubles = await listMatches("?mode=2v2")

		const playedAts = all.map((listed) => listed.playedAt)
		expect(playedAts).toEqual(playedAts.toSorted((a, b) => b - a))
		expect(all.map((listed) => listed.id)).not.toContain("live-1")
		expect(page.map((listed) => listed.id)).toEqual([older])
		expect(doubles.every((listed) => listed.mode === "2v2")).toBe(true)
		expect(doubles.find((listed) => listed.id === newer)).toMatchObject({
			blue: [
				{ id: ids.Tereza, name: "Tereza Nová" },
				{ id: ids.Ondra, name: "Ondra" },
			],
			orange: [
				{ id: ids.Filip, name: "Filip Malý" },
				{ id: ids.Adam, name: "Adam" },
			],
			edited: false,
		})
	})
})

describe("positions", () => {
	const NO_ROLES = "This team has no positions."
	const NOT_THERE = "The swap has to be at a score this match went through."
	const OUT_OF_ORDER = "The swaps have to follow the score in order."

	const SWAPS: RoleSwap[] = [
		{ side: "blue", scoreBlue: 3, scoreOrange: 2 },
		{ side: "orange", scoreBlue: 5, scoreOrange: 4 },
	]

	const recordedTwoOnTwo = (roleSwaps?: RoleSwap[]) =>
		recorded({
			blue: [ids.Tereza!, ids.Filip!],
			orange: [ids.Ondra!, ids.Adam!],
			roleSwaps,
		})

	const shown = async (id: string) => (await getMatch(id)).json<MatchBody>()

	it("stores the starting positions and the swaps of a logged match", async () => {
		const id = await recordedTwoOnTwo(SWAPS)

		expect(await shown(id)).toMatchObject({
			roleSwaps: SWAPS,
			blue: [
				{ id: ids.Tereza, role: "defense" },
				{ id: ids.Filip, role: "attack" },
			],
			orange: [
				{ id: ids.Ondra, role: "defense" },
				{ id: ids.Adam, role: "attack" },
			],
		})
		const [created] = await changesOf(id)
		expect(created!.after).toMatchObject({
			rows: {
				match: [{ roleSwaps: SWAPS }],
				matchPlayer: [
					{ playerId: ids.Tereza, role: "defense" },
					{ playerId: ids.Filip, role: "attack" },
					{ playerId: ids.Ondra, role: "defense" },
					{ playerId: ids.Adam, role: "attack" },
				],
			},
		})
		const listed = await listMatches("?mode=2v2")
		expect(listed.find((found) => found.id === id)).toEqual(await shown(id))
	})

	it("gives positions only to a pair", async () => {
		const twoOnOne = await recorded({
			mode: "2v1",
			blue: [ids.Tereza!],
			orange: [ids.Ondra!, ids.Filip!],
			roleSwaps: [{ side: "orange", scoreBlue: 1, scoreOrange: 1 }],
		})
		const oneOnOne = await recorded({
			blue: [ids.Tereza!],
			orange: [ids.Ondra!],
		})

		expect(await shown(twoOnOne)).toMatchObject({
			blue: [{ id: ids.Tereza, role: null }],
			orange: [
				{ id: ids.Ondra, role: "defense" },
				{ id: ids.Filip, role: "attack" },
			],
		})
		expect(await shown(oneOnOne)).toMatchObject({
			roleSwaps: [],
			blue: [{ role: null }],
			orange: [{ role: null }],
		})
	})

	it("refuses swaps that could not have happened", async () => {
		const cases = [
			{
				lineup: { blue: [ids.Tereza!], orange: [ids.Ondra!] },
				roleSwaps: [{ side: "blue", scoreBlue: 1, scoreOrange: 0 }],
				message: NO_ROLES,
			},
			{
				lineup: {
					mode: "2v1",
					blue: [ids.Tereza!, ids.Filip!],
					orange: [ids.Ondra!],
				},
				roleSwaps: [{ side: "orange", scoreBlue: 1, scoreOrange: 0 }],
				message: NO_ROLES,
			},
			{
				lineup: {
					blue: [ids.Tereza!, ids.Filip!],
					orange: [ids.Ondra!, ids.Adam!],
				},
				roleSwaps: [{ side: "blue", scoreBlue: 3, scoreOrange: 8 }],
				message: NOT_THERE,
			},
			{
				lineup: {
					blue: [ids.Tereza!, ids.Filip!],
					orange: [ids.Ondra!, ids.Adam!],
				},
				roleSwaps: [
					{ side: "blue", scoreBlue: 5, scoreOrange: 4 },
					{ side: "orange", scoreBlue: 4, scoreOrange: 4 },
				],
				message: OUT_OF_ORDER,
			},
		] satisfies {
			lineup: Omit<RecordParams, "roleSwaps">
			roleSwaps: RoleSwap[]
			message: string
		}[]
		const matchesBefore = await db.$count(match)

		for (const { lineup, roleSwaps, message } of cases) {
			const response = await recordMatch({ ...lineup, roleSwaps })

			expect(response.status).toBe(400)
			expect(await response.json()).toEqual({ message })
		}
		expect(await db.$count(match)).toBe(matchesBefore)
	})

	it("refuses a swap at or after the end of the match, or twice at one score", async () => {
		const lineup = {
			blue: [ids.Tereza!, ids.Filip!],
			orange: [ids.Ondra!, ids.Adam!],
			scoreBlue: 10,
			scoreOrange: 5,
		}
		const refused = [
			[{ side: "blue", scoreBlue: 10, scoreOrange: 0 }],
			[{ side: "orange", scoreBlue: 10, scoreOrange: 5 }],
			[{ side: "blue", scoreBlue: 9, scoreOrange: 6 }],
			[
				{ side: "blue", scoreBlue: 4, scoreOrange: 2 },
				{ side: "blue", scoreBlue: 4, scoreOrange: 2 },
			],
		] satisfies RoleSwap[][]

		for (const roleSwaps of refused) {
			const response = await recordMatch({ ...lineup, roleSwaps })

			expect(response.status).toBe(400)
			expect(await response.json()).toEqual({ message: NOT_THERE })
		}
		const lastMoment = await recordMatch({
			...lineup,
			roleSwaps: [{ side: "blue", scoreBlue: 9, scoreOrange: 5 }],
		})
		expect(lastMoment.status).toBe(201)
	})

	it("refuses more swaps than a match can hold", async () => {
		const roleSwaps = Array.from(
			{ length: MAX_ROLE_SWAPS + 1 },
			(_, index) => ({
				side: index % 2 === 0 ? ("blue" as const) : ("orange" as const),
				scoreBlue: Math.min(index, 9),
				scoreOrange: 0,
			}),
		)

		const response = await recordMatch({
			blue: [ids.Tereza!, ids.Filip!],
			orange: [ids.Ondra!, ids.Adam!],
			roleSwaps,
		})

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({ message: "Invalid request." })
	})

	it("keeps the stored swaps when an edit leaves them out", async () => {
		const id = await recordedTwoOnTwo(SWAPS)

		const response = await editMatch(id, { durationMinutes: 6, version: 1 })

		expect(response.status).toBe(200)
		expect(await shown(id)).toMatchObject({
			roleSwaps: SWAPS,
			durationMs: 360_000,
			blue: [{ role: "defense" }, { role: "attack" }],
		})
	})

	it("replaces the swaps and the starting positions with edited ones", async () => {
		const id = await recordedTwoOnTwo(SWAPS)
		const edited: RoleSwap[] = [
			{ side: "orange", scoreBlue: 0, scoreOrange: 0 },
		]

		const response = await editMatch(id, {
			blue: [ids.Filip, ids.Tereza],
			roleSwaps: edited,
			version: 1,
		})

		expect(response.status).toBe(200)
		expect(await shown(id)).toMatchObject({
			roleSwaps: edited,
			blue: [
				{ id: ids.Filip, role: "defense" },
				{ id: ids.Tereza, role: "attack" },
			],
			orange: [
				{ id: ids.Ondra, role: "defense" },
				{ id: ids.Adam, role: "attack" },
			],
		})
		const [, logged] = await changesOf(id)
		expect(logged).toMatchObject({
			before: { rows: { match: [{ roleSwaps: SWAPS }] } },
			after: {
				rows: {
					match: [{ roleSwaps: edited }],
					matchPlayer: [
						{ playerId: ids.Filip, role: "defense" },
						{ playerId: ids.Tereza, role: "attack" },
						{ playerId: ids.Ondra, role: "defense" },
						{ playerId: ids.Adam, role: "attack" },
					],
				},
			},
		})
	})

	it("refuses an edit that leaves the kept swaps impossible", async () => {
		const id = await recordedTwoOnTwo(SWAPS)

		const lowered = await editMatch(id, { scoreOrange: 3, version: 1 })
		const solo = await editMatch(id, {
			mode: "2v1",
			orange: [ids.Ondra],
			version: 1,
		})
		const cleared = await editMatch(id, {
			mode: "2v1",
			orange: [ids.Ondra],
			roleSwaps: [],
			version: 1,
		})

		expect(lowered.status).toBe(400)
		expect(await lowered.json()).toEqual({ message: NOT_THERE })
		expect(solo.status).toBe(400)
		expect(await solo.json()).toEqual({ message: NO_ROLES })
		expect(cleared.status).toBe(200)
		expect(await shown(id)).toMatchObject({
			mode: "2v1",
			roleSwaps: [],
			blue: [{ role: "defense" }, { role: "attack" }],
			orange: [{ id: ids.Ondra, role: null }],
		})
	})

	it("lets an edit through a match stored with swaps that cancel out or come at the end, and cleans them", async () => {
		const doubled = await recordedTwoOnTwo()
		const atTheEnd = await recordedTwoOnTwo()
		await db
			.update(match)
			.set({ roleSwaps: [SWAPS[0]!, SWAPS[0]!, SWAPS[1]!] })
			.where(eq(match.id, doubled))
		await db
			.update(match)
			.set({
				scoreOrange: 5,
				roleSwaps: [SWAPS[1]!, { side: "blue", scoreBlue: 10, scoreOrange: 5 }],
			})
			.where(eq(match.id, atTheEnd))

		const lengthOnly = await editMatch(doubled, {
			durationMinutes: 12,
			version: 1,
		})
		const lineupOnly = await editMatch(atTheEnd, {
			blue: [ids.Filip, ids.Tereza],
			version: 1,
		})

		expect(lengthOnly.status).toBe(200)
		expect(await shown(doubled)).toMatchObject({
			durationMs: 720_000,
			roleSwaps: [SWAPS[1]],
		})
		expect(lineupOnly.status).toBe(200)
		expect(await shown(atTheEnd)).toMatchObject({
			roleSwaps: [SWAPS[1]],
			blue: [{ id: ids.Filip }, { id: ids.Tereza }],
		})
	})

	it("does not guess positions for a match from before them", async () => {
		const id = await recordedTwoOnTwo()
		await db
			.update(matchPlayer)
			.set({ role: null })
			.where(eq(matchPlayer.matchId, id))

		await editMatch(id, { scoreOrange: 8, version: 1 })
		const kept = await shown(id)
		await editMatch(id, {
			blue: [ids.Tereza, ids.Filip],
			orange: [ids.Adam, ids.Ondra],
			version: 2,
		})
		const given = await shown(id)

		expect(kept).toMatchObject({
			scoreOrange: 8,
			blue: [{ role: null }, { role: null }],
			orange: [{ role: null }, { role: null }],
		})
		expect(given).toMatchObject({
			orange: [
				{ id: ids.Adam, role: "defense" },
				{ id: ids.Ondra, role: "attack" },
			],
		})
	})
})

describe("who created it", () => {
	let member: { cookie: string; userId: string; playerId: string }

	beforeAll(async () => {
		member = await signInMember({ adminCookie: admin.cookie, name: "Zdena" })
	})

	const getAs = async <Body>(path: string, cookie?: string) =>
		(await apiRequest({ path, cookie })).json<Body>()

	it("tells the creator a match is theirs and shows nobody the creator's id", async () => {
		const id = await recorded({ blue: [ids.Tereza!], orange: [ids.Ondra!] })
		const pathOf = `/api/matches/${id}`

		const forAdmin = await getAs<Record<string, unknown>>(pathOf, admin.cookie)
		const forMember = await getAs<Record<string, unknown>>(
			pathOf,
			member.cookie,
		)
		const signedOut = await getAs<Record<string, unknown>>(pathOf)
		const listed = (
			await getAs<Record<string, unknown>[]>("/api/matches", admin.cookie)
		).find((found) => found.id === id)

		expect(forAdmin).toMatchObject({ mine: true })
		expect(listed).toMatchObject({ mine: true })
		expect(forMember).toMatchObject({ mine: false })
		expect(signedOut).toMatchObject({ mine: false })
		for (const body of [forAdmin, forMember, signedOut, listed]) {
			expect(body).not.toHaveProperty("createdBy")
		}
	})

	it("does the same for a live match, from the list and from each action", async () => {
		const started = await apiRequest({
			path: "/api/live",
			method: "POST",
			cookie: member.cookie,
			body: { mode: "1v1", blue: [ids.Filip], orange: [ids.Adam] },
		})
		const created = await started.json<Record<string, unknown>>()
		const scored = await (
			await apiRequest({
				path: `/api/live/${created.id}/goal`,
				method: "POST",
				cookie: member.cookie,
				body: { side: "blue" },
			})
		).json<Record<string, unknown>>()
		const forMember = await getAs<{ running: Record<string, unknown> }>(
			"/api/live",
			member.cookie,
		)
		const signedOut = await getAs<Record<string, unknown>>(
			`/api/live/${created.id}`,
		)
		const forAdmin = await getAs<Record<string, unknown>>(
			`/api/live/${created.id}`,
			admin.cookie,
		)
		await apiRequest({
			path: `/api/live/${created.id}/cancel`,
			method: "POST",
			cookie: member.cookie,
		})

		expect(created).toMatchObject({ mine: true })
		expect(scored).toMatchObject({ mine: true })
		expect(forMember.running).toMatchObject({ id: created.id, mine: true })
		expect(signedOut).toMatchObject({ mine: false })
		expect(forAdmin).toMatchObject({ mine: false })
		for (const body of [created, scored, forMember.running, signedOut]) {
			expect(body).not.toHaveProperty("createdBy")
		}
	})

	it("does the same for a tournament", async () => {
		const { id } = await (
			await apiRequest({
				path: "/api/tournaments",
				method: "POST",
				cookie: member.cookie,
				body: {
					name: "Čí je",
					format: "round_robin",
					mode: "1v1",
					entrants: [{ players: [ids.Tereza] }, { players: [ids.Ondra] }],
				},
			})
		).json<{ id: string }>()
		type Detail = { tournament: Record<string, unknown> }

		const forMember = await getAs<Detail>(
			`/api/tournaments/${id}`,
			member.cookie,
		)
		const signedOut = await getAs<Detail>(`/api/tournaments/${id}`)

		expect(forMember.tournament).toMatchObject({ mine: true })
		expect(signedOut.tournament).toMatchObject({ mine: false })
		expect(signedOut.tournament).not.toHaveProperty("createdBy")
	})
})

describe("input bounds", () => {
	const INVALID = { message: "Invalid request." }
	const longId = "x".repeat(65)

	const send = (path: string, method: string, body?: unknown) =>
		apiRequest({ path, method, cookie: admin.cookie, body })

	it("refuses oversized arrays", async () => {
		const many = (count: number) =>
			Array.from({ length: count }, (_, index) => `p${index}`)
		const cup = await (
			await send("/api/tournaments", "POST", {
				name: "Meze",
				format: "round_robin",
				mode: "1v1",
				entrants: [{ players: [ids.Tereza] }, { players: [ids.Ondra] }],
			})
		).json<{ id: string }>()

		const responses = [
			await recordMatch({ blue: many(3), orange: [ids.Ondra!] }),
			await send("/api/tournaments", "POST", {
				name: "Velký",
				format: "round_robin",
				mode: "1v1",
				entrants: many(65).map((id) => ({ players: [id] })),
			}),
			await send(`/api/tournaments/${cup.id}/entrants`, "POST", {
				players: many(3),
			}),
			await send(`/api/tournaments/${cup.id}/bracket-order`, "PUT", {
				entrantIds: many(65),
			}),
		]

		for (const response of responses) {
			expect(response.status).toBe(400)
			expect(await response.json()).toEqual(INVALID)
		}
	})

	it("refuses an overlong id, name or cursor", async () => {
		const id = await recorded({ blue: [ids.Tereza!], orange: [ids.Ondra!] })

		const responses = [
			await recordMatch({ blue: [longId], orange: [ids.Ondra!] }),
			await editMatch(id, { tournamentId: longId, version: 1 }),
			await send("/api/players", "POST", { name: "E".repeat(201) }),
			await send(`/api/players/${ids.Adam}`, "PATCH", {
				name: "E".repeat(201),
				version: 1,
			}),
			await send(`/api/players/${ids.Adam}/merge`, "POST", { intoId: longId }),
			await send("/api/tournaments", "POST", {
				name: "T".repeat(201),
				format: "round_robin",
				mode: "1v1",
				entrants: [{ players: [ids.Tereza] }, { players: [ids.Ondra] }],
			}),
			await apiRequest({ path: `/api/matches?before=5&beforeId=${longId}` }),
			await apiRequest({ path: `/api/history?before=5&beforeId=${longId}` }),
		]

		for (const response of responses) {
			expect(response.status).toBe(400)
			expect(await response.json()).toEqual(INVALID)
		}
	})
})

describe("ELO change", () => {
	type Rated = MatchBody & {
		ratingChange: { blue: number; orange: number } | null
	}

	const rated = async (id: string) =>
		(await (await getMatch(id)).json()) as Rated

	const players: Record<string, string> = {}
	let first: string

	beforeAll(async () => {
		for (const name of ["Gábina", "Hugo"]) {
			const response = await apiRequest({
				path: "/api/players",
				method: "POST",
				cookie: admin.cookie,
				body: { name },
			})
			players[name] = (await response.json<{ id: string }>()).id
		}
	})

	it("gives each side of a listed match its change, the loser's negated", async () => {
		first = await recorded({
			blue: [players.Gábina!],
			orange: [players.Hugo!],
			scoreBlue: 10,
			scoreOrange: 0,
		})

		const listed = (await listMatches()).find(({ id }) => id === first) as Rated

		// Two new players each expect 0.5, so 10:0 moves 32 × ln 11 / 2.
		expect(listed.ratingChange).toEqual({
			blue: Math.round(16 * Math.log(11)),
			orange: -Math.round(16 * Math.log(11)),
		})
		expect(listed.ratingChange!.blue).toBeGreaterThan(0)
		expect((await rated(first)).ratingChange).toEqual(listed.ratingChange)
	})

	it("follows an edited score, in that match and in the ones after it", async () => {
		const second = await recorded({
			blue: [players.Hugo!],
			orange: [players.Gábina!],
			scoreBlue: 10,
			scoreOrange: 5,
		})
		const secondBefore = (await rated(second)).ratingChange

		const response = await editMatch(first, {
			scoreOrange: 8,
			version: (await rated(first)).version,
		})

		expect(response.status).toBe(200)
		expect((await rated(first)).ratingChange).toEqual({
			blue: Math.round(16 * Math.log(3)),
			orange: -Math.round(16 * Math.log(3)),
		})
		const secondAfter = (await rated(second)).ratingChange
		expect(secondAfter).not.toEqual(secondBefore)
		expect(secondAfter!.orange).toBe(-secondAfter!.blue)
	})
})
