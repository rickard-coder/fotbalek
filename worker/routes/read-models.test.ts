import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import { finishedMatch } from "../__support__/finished-match"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { matchPlayer } from "../db/schema"
import { computeRatings } from "../domain/elo"
import { loadFinishedMatches } from "../services/load-finished-matches"

type Row = {
	rank: number
	playerId: string
	name: string
	initials: string
	rating: number
	played: number
	won: number
	lost: number
	form: ("V" | "P")[]
}

type Seat = { id: string; name: string }

type PositionLine = {
	played: number
	won: number
	lost: number
	goalsFor: number
	goalsAgainst: number
}

type ProfileBody = {
	name: string
	rank: number | null
	rating: number
	played: number
	won: number
	lost: number
	eloHistory: number[]
	bestTeammate: { playerId: string; name: string } | null
	avgDurationMs: number | null
	shortestMs: number | null
	longestMs: number | null
	handicap: { won: number; lost: number } | null
	positions: { defense: PositionLine; attack: PositionLine } | null
	recent: {
		id: string
		mode: string
		scoreBlue: number
		scoreOrange: number
		won: boolean
		blue: Seat[]
		orange: Seat[]
	}[]
}

type HomeBody = {
	leaderboard: Row[]
	playerCount: number
}

const MINUTE_MS = 60_000

const db = getDb(env)
let admin: { cookie: string; userId: string }
const ids: Record<string, string> = {}
const matchIds: string[] = []

const send = async (path: string, method: string, body?: unknown) => {
	const response = await apiRequest({
		path,
		method,
		cookie: admin.cookie,
		body,
	})
	if (!response.ok) {
		throw new Error(`${response.status} ${await response.text()}`)
	}
	return response.json<{ id: string }>()
}

const PLAYED = [
	{
		playedAt: 1_000,
		blue: ["Tereza"],
		orange: ["Ondra"],
		scoreBlue: 10,
		scoreOrange: 4,
		durationMinutes: 5,
	},
	{
		playedAt: 2_000,
		blue: ["Ondra", "Filip"],
		orange: ["Adam", "Bára"],
		scoreBlue: 10,
		scoreOrange: 8,
	},
	{
		playedAt: 3_000,
		blue: ["Tereza", "Kuba"],
		orange: ["Ondra", "Filip"],
		scoreBlue: 10,
		scoreOrange: 6,
		durationMinutes: 7,
	},
]

const replayed = (from: number) =>
	computeRatings({
		matches: PLAYED.slice(from).map(({ blue, orange, ...rest }, index) =>
			finishedMatch({
				id: matchIds[from + index]!,
				playedAt: rest.playedAt,
				blue: blue.map((name) => ids[name]!),
				orange: orange.map((name) => ids[name]!),
				scoreBlue: rest.scoreBlue,
				scoreOrange: rest.scoreOrange,
			}),
		),
	}).ratings

const get = async <Body>(path: string) =>
	(await apiRequest({ path })).json<Body>()

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	for (const name of [
		"Tereza Nováková",
		"Ondra",
		"Filip Malý",
		"Adam",
		"Bára",
		"Kuba",
	]) {
		ids[name.split(" ")[0]!] = (await send("/api/players", "POST", { name })).id
	}
	for (const { blue, orange, ...rest } of PLAYED) {
		const recorded = await send("/api/matches", "POST", {
			mode: blue.length === 2 ? "2v2" : "1v1",
			blue: blue.map((name) => ids[name]),
			orange: orange.map((name) => ids[name]),
			...rest,
		})
		matchIds.push(recorded.id)
	}
})

describe("loadFinishedMatches", () => {
	it("loads finished matches with their lineups and skips live ones", async () => {
		const live = await send("/api/live", "POST", {
			mode: "1v1",
			blue: [ids.Adam],
			orange: [ids.Bára],
		})

		const matches = await loadFinishedMatches({ db })

		expect(matches.map((loaded) => loaded.id).toSorted()).toEqual(
			matchIds.toSorted(),
		)
		expect(matches.find((loaded) => loaded.id === matchIds[2])).toEqual({
			id: matchIds[2],
			playedAt: 3_000,
			mode: "2v2",
			blue: [ids.Tereza, ids.Kuba],
			orange: [ids.Ondra, ids.Filip],
			scoreBlue: 10,
			scoreOrange: 6,
			durationMs: 7 * MINUTE_MS,
			roles: {
				[ids.Tereza!]: "defense",
				[ids.Kuba!]: "attack",
				[ids.Ondra!]: "defense",
				[ids.Filip!]: "attack",
			},
			swaps: [],
		})
		await send(`/api/live/${live.id}/cancel`, "POST")
	})
})

describe("leaderboard", () => {
	it("ranks everyone who played by rating", async () => {
		const rows = await get<Row[]>("/api/leaderboard")

		const expected = replayed(0)
		expect(rows).toHaveLength(6)
		expect(rows.map((row) => row.rank)).toEqual([1, 2, 3, 4, 5, 6])
		const ratings = rows.map((row) => row.rating)
		expect(ratings).toEqual(ratings.toSorted((a, b) => b - a))
		for (const row of rows) {
			expect(row.rating).toBe(Math.round(expected.get(row.playerId)!))
		}
		expect(rows.find((row) => row.playerId === ids.Tereza)).toMatchObject({
			name: "Tereza Nováková",
			initials: "TN",
			won: 2,
			lost: 0,
			form: ["V", "V"],
		})
		expect(rows.find((row) => row.playerId === ids.Kuba)).toMatchObject({
			initials: "KU",
		})
	})

	it("is the top 5 on the home page, which leaves live matches to /api/live", async () => {
		const home = await get<HomeBody>("/api/home")

		const rows = await get<Row[]>("/api/leaderboard")
		expect(home).toEqual({ leaderboard: rows.slice(0, 5), playerCount: 7 })
	})
})

describe("profile", () => {
	it("averages the length of only the matches that have one", async () => {
		const profile = await get<ProfileBody>(`/api/players/${ids.Ondra}/profile`)

		expect(profile).toMatchObject({
			name: "Ondra",
			played: 3,
			won: 1,
			lost: 2,
			avgDurationMs: 6 * MINUTE_MS,
			shortestMs: 5 * MINUTE_MS,
			longestMs: 7 * MINUTE_MS,
		})
		expect(profile).toHaveProperty("streak.count", expect.any(Number))
	})

	it("carries the rank, the rounded ratings and the last three matches", async () => {
		const rows = await get<Row[]>("/api/leaderboard")
		const ondra = rows.find((row) => row.playerId === ids.Ondra)!

		const profile = await get<ProfileBody>(`/api/players/${ids.Ondra}/profile`)

		expect(profile.rank).toBe(ondra.rank)
		expect(profile.rating).toBe(ondra.rating)
		expect(profile.eloHistory).toHaveLength(3)
		expect(profile.eloHistory.at(-1)).toBe(ondra.rating)
		expect(profile.eloHistory.every(Number.isInteger)).toBe(true)
		expect(profile.bestTeammate).toMatchObject({
			playerId: ids.Filip,
			name: "Filip Malý",
		})
		expect(profile.recent.map((recent) => recent.id)).toEqual(
			matchIds.toReversed(),
		)
		expect(profile.recent[0]).toMatchObject({
			won: false,
			scoreBlue: 10,
			scoreOrange: 6,
			blue: [
				{ id: ids.Tereza, name: "Tereza Nováková", role: "defense" },
				{ id: ids.Kuba, name: "Kuba", role: "attack" },
			],
			roleSwaps: [],
		})
	})

	it("has no rank before the first game", async () => {
		const id = (await send("/api/players", "POST", { name: "Nováček" })).id

		const profile = await get<ProfileBody>(`/api/players/${id}/profile`)

		expect(profile).toMatchObject({
			name: "Nováček",
			rank: null,
			rating: 1000,
			played: 0,
			avgDurationMs: null,
			recent: [],
		})
	})

	it("answers 404 for a player who does not exist", async () => {
		const response = await apiRequest({ path: "/api/players/nobody/profile" })

		expect(response.status).toBe(404)
		expect(await response.json()).toEqual({ message: "Hráč neexistuje." })
	})
})

describe("after changes", () => {
	it("replays the ratings without a deleted match", async () => {
		const before = await get<Row[]>("/api/leaderboard")

		await send(`/api/matches/${matchIds[0]}`, "DELETE")
		const after = await get<Row[]>("/api/leaderboard")

		const expected = replayed(1)
		for (const row of after) {
			expect(row.rating).toBe(Math.round(expected.get(row.playerId)!))
		}
		expect(after.find((row) => row.playerId === ids.Tereza)).toMatchObject({
			played: 1,
		})
		expect(after).not.toEqual(before)
	})

	it("leaves a hidden player off the leaderboard but keeps their name in matches", async () => {
		await send(`/api/players/${ids.Kuba}`, "DELETE")

		const rows = await get<Row[]>("/api/leaderboard")
		const home = await get<HomeBody>("/api/home")
		const tereza = await get<ProfileBody>(`/api/players/${ids.Tereza}/profile`)

		expect(rows.map((row) => row.playerId)).not.toContain(ids.Kuba)
		expect(home.leaderboard.map((row) => row.playerId)).not.toContain(ids.Kuba)
		expect(home.playerCount).toBe(7)
		expect(tereza.recent[0]!.blue).toContainEqual({
			id: ids.Kuba,
			name: "Kuba",
			role: "attack",
		})
	})
})

describe("2 na 1", () => {
	const recordHandicap = (solo: string, pair: string[]) =>
		send("/api/matches", "POST", {
			mode: "2v1",
			blue: [solo],
			orange: pair,
			scoreBlue: 10,
			scoreOrange: 3,
		})

	it("moves no rating and no leaderboard row", async () => {
		const before = await get<Row[]>("/api/leaderboard")

		await recordHandicap(ids.Tereza!, [ids.Ondra!, ids.Filip!])

		expect(await get<Row[]>("/api/leaderboard")).toEqual(before)
	})

	it("shows in the profile's recent matches and 2 na 1 record but not in its stats", async () => {
		const profileOf = (name: string) =>
			get<ProfileBody>(`/api/players/${ids[name]}/profile`)
		const before = await profileOf("Tereza")

		const { id } = await recordHandicap(ids.Tereza!, [ids.Ondra!, ids.Adam!])

		const tereza = await profileOf("Tereza")
		const { recent: _recent, handicap: _handicap, ...stats } = tereza
		const {
			recent: _recentBefore,
			handicap: handicapBefore,
			...statsBefore
		} = before
		expect(stats).toEqual(statsBefore)
		expect(tereza.recent[0]).toMatchObject({ id, mode: "2v1", won: true })
		expect(tereza.handicap).toEqual({
			won: (handicapBefore?.won ?? 0) + 1,
			lost: handicapBefore?.lost ?? 0,
		})
		expect((await profileOf("Adam")).handicap).toEqual({ won: 0, lost: 1 })
		expect((await profileOf("Bára")).handicap).toBeNull()
	})

	it("keeps a player who only played 2 na 1 off the leaderboard", async () => {
		const { id: solo } = await send("/api/players", "POST", { name: "Sólista" })

		await recordHandicap(solo, [ids.Adam!, ids.Bára!])

		const rows = await get<Row[]>("/api/leaderboard")
		expect(rows.map((row) => row.playerId)).not.toContain(solo)
		expect(
			await get<ProfileBody>(`/api/players/${solo}/profile`),
		).toMatchObject({
			rank: null,
			played: 0,
			rating: 1000,
			handicap: { won: 1, lost: 0 },
		})
	})
})

describe("positions on the profile", () => {
	const positionsOf = async (name: string) =>
		(await get<ProfileBody>(`/api/players/${ids[name]}/profile`)).positions

	beforeAll(async () => {
		for (const name of ["Hana", "Ivan", "Jana", "Libor"]) {
			ids[name] = (await send("/api/players", "POST", { name })).id
		}
	})

	it("are null without a 2 na 2 match that has positions", async () => {
		await send("/api/matches", "POST", {
			mode: "1v1",
			blue: [ids.Hana],
			orange: [ids.Ivan],
			scoreBlue: 10,
			scoreOrange: 2,
		})
		const old = await send("/api/matches", "POST", {
			mode: "2v2",
			blue: [ids.Hana, ids.Ivan],
			orange: [ids.Jana, ids.Libor],
			scoreBlue: 10,
			scoreOrange: 5,
		})
		// Matches from before positions existed have no roles. Nothing reads the
		// ranking between the recording and this, so its cache is not stale.
		await db
			.update(matchPlayer)
			.set({ role: null })
			.where(eq(matchPlayer.matchId, old.id))

		expect(await positionsOf("Hana")).toBeNull()
		expect(await positionsOf("Libor")).toBeNull()
	})

	it("count games under the match position and goals under the position held", async () => {
		await send("/api/matches", "POST", {
			mode: "2v2",
			blue: [ids.Hana, ids.Ivan],
			orange: [ids.Jana, ids.Libor],
			scoreBlue: 10,
			scoreOrange: 6,
			roleSwaps: [{ side: "orange", scoreBlue: 4, scoreOrange: 2 }],
		})

		const none = { played: 0, won: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 }
		expect(await positionsOf("Hana")).toEqual({
			defense: { played: 1, won: 1, lost: 0, goalsFor: 10, goalsAgainst: 6 },
			attack: none,
		})
		// Jana starts in Obrana and swaps at 4:2, so the game counts in Útok.
		expect(await positionsOf("Jana")).toEqual({
			defense: { played: 0, won: 0, lost: 0, goalsFor: 2, goalsAgainst: 4 },
			attack: { played: 1, won: 0, lost: 1, goalsFor: 4, goalsAgainst: 6 },
		})
	})
})
