import { env } from "cloudflare:workers"
import { beforeAll, describe, expect, it } from "vitest"
import { finishedMatch } from "../__support__/finished-match"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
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
	recent: {
		id: string
		scoreBlue: number
		scoreOrange: number
		won: boolean
		blue: Seat[]
		orange: Seat[]
	}[]
}

type HomeBody = {
	live: { running: { id: string } | null; paused: { id: string }[] }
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

	it("is the top 5 on the home page, next to the live matches", async () => {
		const live = await send("/api/live", "POST", {
			mode: "1v1",
			blue: [ids.Adam],
			orange: [ids.Bára],
		})

		const home = await get<HomeBody>("/api/home")

		const rows = await get<Row[]>("/api/leaderboard")
		expect(home.leaderboard).toEqual(rows.slice(0, 5))
		expect(home.playerCount).toBe(7)
		expect(home.live.running?.id).toBe(live.id)
		await send(`/api/live/${live.id}/cancel`, "POST")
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
				{ id: ids.Tereza, name: "Tereza Nováková" },
				{ id: ids.Kuba, name: "Kuba" },
			],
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
		})
	})
})
