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
import { EARLIEST_PLAYED_AT as AT } from "../domain/played-at"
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

type LeaderboardBody = { rows: Row[]; matchCount: number }

type ProfileBody = {
	name: string
	mode: string
	rank: number | null
	rating: number
	leagueSize: number
	played: number
	won: number
	lost: number
	eloHistory: number[]
	bestTeammate: { playerId: string; name: string } | null
	avgDurationMs: number | null
	shortestMs: number | null
	longestMs: number | null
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
	matchCount: number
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
		playedAt: AT + 1_000,
		blue: ["Tereza"],
		orange: ["Ondra"],
		scoreBlue: 10,
		scoreOrange: 4,
		durationMinutes: 5,
	},
	{
		playedAt: AT + 2_000,
		blue: ["Ondra", "Filip"],
		orange: ["Adam", "Bára"],
		scoreBlue: 10,
		scoreOrange: 8,
	},
	{
		playedAt: AT + 3_000,
		blue: ["Tereza", "Kuba"],
		orange: ["Ondra", "Filip"],
		scoreBlue: 10,
		scoreOrange: 6,
		durationMinutes: 7,
	},
]

const modeOf = ({ blue }: { blue: string[] }) =>
	blue.length === 2 ? "2v2" : "1v1"

// The indexes in PLAYED of the matches of that mode.
const playedIn = (mode: string) =>
	PLAYED.flatMap((played, index) => (modeOf(played) === mode ? [index] : []))

const replay = (indexes: number[]) =>
	computeRatings({
		matches: indexes.map((index) => {
			const { blue, orange, ...rest } = PLAYED[index]!
			return finishedMatch({
				id: matchIds[index]!,
				playedAt: rest.playedAt,
				blue: blue.map((name) => ids[name]!),
				orange: orange.map((name) => ids[name]!),
				scoreBlue: rest.scoreBlue,
				scoreOrange: rest.scoreOrange,
			})
		}),
	})

const replayed = (indexes: number[]) => replay(indexes).ratings

const get = async <Body>(path: string) =>
	(await apiRequest({ path })).json<Body>()

const leaderboardIn = (mode: string) =>
	get<LeaderboardBody>(`/api/leaderboard?mode=${mode}`)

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
			mode: modeOf({ blue }),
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
			playedAt: AT + 3_000,
			createdAt: expect.any(Number),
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
	it("ranks everyone who played 2 na 2 by rating", async () => {
		const { rows, matchCount } = await get<LeaderboardBody>(
			"/api/leaderboard?mode=2v2",
		)

		const expected = replayed(playedIn("2v2"))
		expect(matchCount).toBe(2)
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
			played: 1,
			won: 1,
			lost: 0,
			form: ["V"],
		})
		expect(rows.find((row) => row.playerId === ids.Kuba)).toMatchObject({
			initials: "KU",
		})
	})

	it("is the top 5 on the home page, which leaves live matches to /api/live", async () => {
		const home = await get<HomeBody>("/api/home?mode=2v2")

		const { rows } = await get<LeaderboardBody>("/api/leaderboard?mode=2v2")
		expect(home).toEqual({
			leaderboard: rows.slice(0, 5),
			playerCount: 6,
			matchCount: 2,
			lastMatch: expect.objectContaining({ id: matchIds[2] }),
		})
	})
})

describe("profile", () => {
	it("averages the length of only the matches that have one", async () => {
		const profile = await get<ProfileBody>(
			`/api/players/${ids.Ondra}/profile?mode=2v2`,
		)

		// Of Ondra's two 2 na 2 matches only the second has a length.
		expect(profile).toMatchObject({
			name: "Ondra",
			mode: "2v2",
			played: 2,
			won: 1,
			lost: 1,
			avgDurationMs: 7 * MINUTE_MS,
			shortestMs: 7 * MINUTE_MS,
			longestMs: 7 * MINUTE_MS,
		})
		expect(profile).toHaveProperty("streak.count", expect.any(Number))
		expect(
			await get<ProfileBody>(`/api/players/${ids.Ondra}/profile?mode=1v1`),
		).toMatchObject({
			mode: "1v1",
			played: 1,
			won: 0,
			lost: 1,
			avgDurationMs: 5 * MINUTE_MS,
		})
	})

	it("carries the rank, the rounded ratings and the last three matches", async () => {
		const { rows } = await get<LeaderboardBody>("/api/leaderboard?mode=2v2")
		const ondra = rows.find((row) => row.playerId === ids.Ondra)!

		const profile = await get<ProfileBody>(
			`/api/players/${ids.Ondra}/profile?mode=2v2`,
		)

		expect(profile.rank).toBe(ondra.rank)
		expect(profile.rating).toBe(ondra.rating)
		expect(profile.leagueSize).toBe(rows.length)
		expect(profile.eloHistory).toHaveLength(2)
		expect(profile.eloHistory.at(-1)).toBe(ondra.rating)
		expect(profile.eloHistory.every(Number.isInteger)).toBe(true)
		expect(profile.bestTeammate).toMatchObject({
			playerId: ids.Filip,
			name: "Filip Malý",
		})
		// Recent matches span every league, the 1 na 1 one included.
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

describe("ELO change in the profile's recent matches", () => {
	type RecentChanges = { recent: { id: string; ratingChange: number }[] }

	it("is the player's own change, each from its match's league", async () => {
		const changeOf = (index: number, name: string) => {
			const mode = modeOf(PLAYED[index]!)
			const deltas = replay(playedIn(mode)).deltas.get(matchIds[index]!)!
			return Math.round(deltas.get(ids[name]!)!)
		}

		for (const mode of ["1v1", "2v2"]) {
			const { recent } = await get<RecentChanges>(
				`/api/players/${ids.Ondra}/profile?mode=${mode}`,
			)

			expect(recent.map((played) => played.ratingChange)).toEqual([
				changeOf(2, "Ondra"),
				changeOf(1, "Ondra"),
				changeOf(0, "Ondra"),
			])
		}
		const { recent } = await get<RecentChanges>(
			`/api/players/${ids.Tereza}/profile`,
		)
		expect(recent.map((played) => Math.sign(played.ratingChange))).toEqual([
			1, 1,
		])
	})
})

describe("leagues", () => {
	it("default to 1 na 1", async () => {
		const byDefault = await get<LeaderboardBody>("/api/leaderboard")

		expect(byDefault).toEqual(await leaderboardIn("1v1"))
	})

	it("rate 2 na 2 from 2 na 2 matches alone", async () => {
		const twoOnTwo = await leaderboardIn("2v2")

		// Tereza's 1 na 1 win does not move her 2 na 2 rating.
		expect(
			twoOnTwo.rows.find((row) => row.playerId === ids.Tereza),
		).toMatchObject({
			rating: Math.round(replayed(playedIn("2v2")).get(ids.Tereza!)!),
			played: 1,
		})
	})

	it("rank only who played 1 na 1 in the 1 na 1 league", async () => {
		const { rows, matchCount } = await leaderboardIn("1v1")

		const expected = replayed(playedIn("1v1"))
		expect(matchCount).toBe(1)
		expect(rows.map((row) => row.playerId)).toEqual([ids.Tereza, ids.Ondra])
		for (const row of rows) {
			expect(row.rating).toBe(Math.round(expected.get(row.playerId)!))
		}
		expect(rows[0]).toMatchObject({ played: 1, won: 1, lost: 0, form: ["V"] })
	})

	it("count the league's players and matches on the home page", async () => {
		const home = await get<HomeBody>("/api/home?mode=1v1")

		const { rows } = await leaderboardIn("1v1")
		expect(home).toEqual({
			leaderboard: rows,
			playerCount: 2,
			matchCount: 1,
			lastMatch: expect.objectContaining({ id: matchIds[2] }),
		})
	})

	it("show an empty league on the profile of a player who has not played it", async () => {
		const profile = await get<ProfileBody>(
			`/api/players/${ids.Adam}/profile?mode=1v1`,
		)

		expect(profile).toMatchObject({
			mode: "1v1",
			rank: null,
			played: 0,
			rating: 1000,
			leagueSize: 2,
			eloHistory: [],
			bestTeammate: null,
			avgDurationMs: null,
			positions: null,
		})
		expect(profile.recent.map((recent) => recent.id)).toEqual([matchIds[1]])
	})

	it("refuse a league that does not exist", async () => {
		for (const path of [
			"/api/leaderboard",
			"/api/home",
			"/api/elo-history",
			`/api/players/${ids.Ondra}/profile`,
		]) {
			const response = await apiRequest({ path: `${path}?mode=3v3` })

			expect(response.status, path).toBe(400)
			expect(await response.json()).toEqual({ message: "Neplatný požadavek." })
		}
	})
})

describe("after changes", () => {
	it("replays a league without a deleted match and leaves the others alone", async () => {
		const oneOnOne = await leaderboardIn("1v1")

		await send(`/api/matches/${matchIds[1]}`, "DELETE")
		const after = await leaderboardIn("2v2")

		const expected = replayed([2])
		expect(after.matchCount).toBe(1)
		expect(after.rows.map((row) => row.playerId).toSorted()).toEqual(
			[ids.Tereza, ids.Kuba, ids.Ondra, ids.Filip].toSorted(),
		)
		for (const row of after.rows) {
			expect(row.rating).toBe(Math.round(expected.get(row.playerId)!))
		}
		expect(await leaderboardIn("1v1")).toEqual(oneOnOne)
	})

	it("leaves a hidden player off the leaderboard but keeps their name in matches", async () => {
		await send(`/api/players/${ids.Kuba}`, "DELETE")

		const { rows } = await get<LeaderboardBody>("/api/leaderboard?mode=2v2")
		const home = await get<HomeBody>("/api/home?mode=2v2")
		const tereza = await get<ProfileBody>(
			`/api/players/${ids.Tereza}/profile?mode=2v2`,
		)

		expect(rows.map((row) => row.playerId)).not.toContain(ids.Kuba)
		expect(home.leaderboard.map((row) => row.playerId)).not.toContain(ids.Kuba)
		expect(home.playerCount).toBe(3)
		expect(tereza.leagueSize).toBe(3)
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

	const profileOf = (name: string, mode: string) =>
		get<ProfileBody>(`/api/players/${ids[name]}/profile?mode=${mode}`)

	it("rates the solo player and both of the pair in their own league only", async () => {
		const twoOnTwo = await leaderboardIn("2v2")

		const { id } = await recordHandicap(ids.Tereza!, [ids.Ondra!, ids.Filip!])

		const { rows, matchCount } = await leaderboardIn("2v1")
		const { ratings } = computeRatings({
			matches: [
				finishedMatch({
					id,
					playedAt: 1,
					blue: [ids.Tereza!],
					orange: [ids.Ondra!, ids.Filip!],
					scoreBlue: 10,
					scoreOrange: 3,
				}),
			],
		})
		expect(matchCount).toBe(1)
		expect(rows.map((row) => row.playerId)).toEqual([
			ids.Tereza,
			ids.Filip,
			ids.Ondra,
		])
		for (const row of rows) {
			expect(row.rating).toBe(Math.round(ratings.get(row.playerId)!))
		}
		expect(rows[0]!.rating).toBeGreaterThan(1000)
		expect(await leaderboardIn("2v2")).toEqual(twoOnTwo)
	})

	it("shows in the profile's recent matches but only in the 2 na 1 stats", async () => {
		const before = await profileOf("Tereza", "2v2")

		const { id } = await recordHandicap(ids.Tereza!, [ids.Ondra!, ids.Adam!])

		const tereza = await profileOf("Tereza", "2v2")
		const { recent: _recent, ...stats } = tereza
		const { recent: _recentBefore, ...statsBefore } = before
		expect(stats).toEqual(statsBefore)
		expect(tereza.recent[0]).toMatchObject({ id, mode: "2v1", won: true })
		expect(await profileOf("Tereza", "2v1")).toMatchObject({
			mode: "2v1",
			rank: 1,
			played: 2,
			won: 2,
			lost: 0,
		})
		expect(await profileOf("Adam", "2v1")).toMatchObject({
			played: 1,
			won: 0,
			lost: 1,
		})
		expect(await profileOf("Bára", "2v1")).toMatchObject({
			rank: null,
			played: 0,
		})
	})

	it("puts a player who played only 2 na 1 in that league alone", async () => {
		const { id: solo } = await send("/api/players", "POST", { name: "Sólista" })
		ids.Sólista = solo

		await recordHandicap(solo, [ids.Adam!, ids.Bára!])

		const playerIdsIn = async (mode: string) =>
			(await leaderboardIn(mode)).rows.map((row) => row.playerId)
		expect(await playerIdsIn("2v2")).not.toContain(solo)
		expect(await playerIdsIn("1v1")).not.toContain(solo)
		expect(await playerIdsIn("2v1")).toContain(solo)
		expect(await profileOf("Sólista", "2v2")).toMatchObject({
			rank: null,
			played: 0,
			rating: 1000,
		})
		expect(await profileOf("Sólista", "2v1")).toMatchObject({
			rank: expect.any(Number),
			played: 1,
			won: 1,
			leagueSize: 6,
		})
	})
})

describe("positions on the profile", () => {
	const positionsOf = async (name: string) =>
		(await get<ProfileBody>(`/api/players/${ids[name]}/profile?mode=2v2`))
			.positions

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

describe("monthly table", () => {
	type MonthRow = {
		rank: number
		playerId: string
		name: string
		initials: string
		gain: number
		won: number
		lost: number
		rating: number
	}
	type MonthBody = { rows: MonthRow[]; matchCount: number; idle: string[] }

	// Every other match in this file is dated no later than now, so a month
	// starting a minute from now holds only the ones recorded below.
	let since: number

	const monthOf = (query: string) =>
		get<MonthBody>(`/api/leaderboard/month?${query}`)

	const oneOnOne = (blue: string, orange: string, playedAt: number) =>
		send("/api/matches", "POST", {
			mode: "1v1",
			blue: [ids[blue]],
			orange: [ids[orange]],
			scoreBlue: 10,
			scoreOrange: 8,
			playedAt,
		})

	beforeAll(async () => {
		for (const name of [
			"Radim",
			"Vilém",
			"Quido",
			"Prokop",
			"Chrudoš",
			"Hugo",
			"Tobiáš",
		]) {
			ids[name] = (await send("/api/players", "POST", { name })).id
		}
		since = Date.now() + MINUTE_MS
		// Last month: Radim and Vilém play, then sit this one out; Hugo beats
		// Vilém, so he starts this month a little above Quido.
		await oneOnOne("Radim", "Vilém", since - 1_000)
		await oneOnOne("Hugo", "Vilém", since - 500)
		// Quido wins twice by 2, Prokop once by 8.
		await oneOnOne("Quido", "Chrudoš", since)
		await oneOnOne("Quido", "Hugo", since + 1_000)
		await send("/api/matches", "POST", {
			mode: "1v1",
			blue: [ids.Prokop],
			orange: [ids.Tobiáš],
			scoreBlue: 10,
			scoreOrange: 2,
			playedAt: since + 2_000,
		})
	})

	it("sums each player's ELO changes in the league since the 1st", async () => {
		const { rows, matchCount } = await monthOf(`mode=1v1&since=${since}`)

		const ratings = new Map(
			(await leaderboardIn("1v1")).rows.map((row) => [
				row.playerId,
				row.rating,
			]),
		)
		expect(matchCount).toBe(3)
		// Quido's 17.58 + 17.53 and Prokop's 35.16 both show as 35; the tie
		// goes to more wins. Hugo and Chrudoš tie on -18 and on wins this
		// month, so the Czech alphabet decides: H comes before Ch.
		expect(rows).toEqual(
			(
				[
					["Quido", 35, 2, 0],
					["Prokop", 35, 1, 0],
					["Hugo", -18, 0, 1],
					["Chrudoš", -18, 0, 1],
					["Tobiáš", -35, 0, 1],
				] as const
			).map(([name, gain, won, lost], index) => ({
				rank: index + 1,
				playerId: ids[name],
				name,
				initials: name.slice(0, 2).toUpperCase(),
				gain,
				won,
				lost,
				rating: ratings.get(ids[name]!),
			})),
		)
	})

	it("matches the replayed deltas of the month's matches", async () => {
		const loaded = await loadFinishedMatches({ db })
		const { deltas } = computeRatings({
			matches: loaded.filter((found) => found.mode === "1v1"),
		})
		const gainOf = (name: string) =>
			Math.round(
				loaded
					.filter((found) => found.mode === "1v1" && found.playedAt >= since)
					.reduce(
						(total, found) =>
							total + (deltas.get(found.id)?.get(ids[name]!) ?? 0),
						0,
					),
			)

		const { rows } = await monthOf(`mode=1v1&since=${since}`)

		for (const row of rows) expect(row.gain).toBe(gainOf(row.name))
	})

	it("names the league's ranked players without a match this month, in rank order", async () => {
		const { rows, idle } = await monthOf(`mode=1v1&since=${since}`)

		const played = new Set(rows.map((row) => row.playerId))
		const ranked = (await leaderboardIn("1v1")).rows
		expect(idle).toEqual(
			ranked.filter((row) => !played.has(row.playerId)).map((row) => row.name),
		)
		expect(idle).toContain("Radim")
		expect(idle).toContain("Vilém")
		expect(idle.indexOf("Radim")).toBeLessThan(idle.indexOf("Vilém"))
	})

	it("is empty before the month's first match", async () => {
		const later = since + 10 * MINUTE_MS

		const month = await monthOf(`mode=1v1&since=${later}`)

		expect(month).toEqual({
			rows: [],
			matchCount: 0,
			idle: (await leaderboardIn("1v1")).rows.map((row) => row.name),
		})
	})

	it("counts only the picked league, 1 na 1 by default", async () => {
		expect(await monthOf(`since=${since}`)).toEqual(
			await monthOf(`mode=1v1&since=${since}`),
		)
		expect(await monthOf(`mode=2v2&since=${since}`)).toMatchObject({
			rows: [],
			matchCount: 0,
		})
	})

	it("refuses a start that is not a time since 2020 and before tomorrow", async () => {
		const DAY_MS = 24 * 60 * MINUTE_MS
		for (const query of [
			"",
			"mode=1v1",
			"since=abc",
			`since=${since}.5`,
			`since=${Date.UTC(2020, 0, 1) - 1}`,
			`since=${Date.now() + 2 * DAY_MS}`,
			`mode=3v3&since=${since}`,
		]) {
			const response = await apiRequest({
				path: `/api/leaderboard/month?${query}`,
			})

			expect(response.status, query).toBe(400)
			expect(await response.json()).toEqual({ message: "Neplatný požadavek." })
		}
	})

	it("counts no match whose players are all hidden, so the caption agrees with the table", async () => {
		for (const name of ["Otakar", "Zbyněk"]) {
			ids[name] = (await send("/api/players", "POST", { name })).id
		}
		await oneOnOne("Otakar", "Zbyněk", since + 3_000)
		const before = await monthOf(`mode=1v1&since=${since}`)
		expect(before.matchCount).toBe(4)

		// Players who have played are hidden rather than deleted.
		await send(`/api/players/${ids.Otakar}`, "DELETE")
		await send(`/api/players/${ids.Zbyněk}`, "DELETE")

		const after = await monthOf(`mode=1v1&since=${since}`)
		expect(after.matchCount).toBe(3)
		expect(after.rows.map((row) => row.name)).not.toContain("Otakar")
		expect(after.rows).toHaveLength(5)
	})
})
