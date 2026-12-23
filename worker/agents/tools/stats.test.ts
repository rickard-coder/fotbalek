import { beforeAll, describe, expect, it } from "vitest"
import {
	callTool,
	connectAgent,
	refusedTool,
} from "../../__support__/test-agent"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
} from "../../__support__/test-app"
import { EARLIEST_PLAYED_AT } from "../../domain/played-at"

type Row = { rank: number; name: string; won: number; lost: number }
type Leaderboard = { rows: Row[]; matchCount: number }
type MonthLeaderboard = Leaderboard & { since: string; idle: string[] }
type EloHistory = {
	players: {
		playerId: string
		name: string
		matchCount: number
		points: { matchId: string; playedAt: string; rating: number }[]
	}[]
	notPlayed: string[]
}
type PositionElo = Record<"defense" | "attack", { name: string }[]>
type Profile = {
	playerId: string
	name: string
	mode: string
	played: number
	won: number
	recent: { playedAt: string }[]
}

const DAY_MS = 24 * 60 * 60 * 1000
const OLD = EARLIEST_PLAYED_AT + DAY_MS

const ids: Record<string, string> = {}
let token: string

const post = async (path: string, body: unknown, cookie: string) => {
	const response = await apiRequest({ path, method: "POST", cookie, body })
	if (!response.ok) throw new Error(await response.text())
	return response.json<{ id: string }>()
}

const iso = (time: number) => new Date(time).toISOString()

beforeAll(async () => {
	await applyTestMigrations()
	const { cookie } = await signInAdmin()
	for (const name of ["Adam", "Bára", "Cyril", "Dana"]) {
		ids[name] = (await post("/api/players", { name }, cookie)).id
	}
	const { Adam, Bára, Cyril, Dana } = ids
	const oneOnOne = { mode: "1v1", scoreBlue: 10, scoreOrange: 4 }
	for (const [blue, orange, playedAt] of [
		[Adam, Bára, OLD],
		[Adam, Bára, OLD + 1],
		[Cyril, Adam, Date.now()],
	] as const) {
		await post(
			"/api/matches",
			{ ...oneOnOne, blue: [blue], orange: [orange], playedAt },
			cookie,
		)
	}
	await post(
		"/api/matches",
		{
			mode: "2v2",
			blue: [Adam, Bára],
			orange: [Cyril, Dana],
			scoreBlue: 10,
			scoreOrange: 8,
			playedAt: OLD,
		},
		cookie,
	)
	token = await connectAgent({ cookie })
})

describe("get_leaderboard", () => {
	it("ranks the 1v1 league unless told otherwise", async () => {
		const name = "get_leaderboard"
		const singles = await callTool<Leaderboard>({ token, name })
		const doubles = await callTool<Leaderboard>({
			token,
			name,
			args: { mode: "2v2" },
		})

		expect(singles.matchCount).toBe(3)
		expect(singles.rows.map((row) => row.name).toSorted()).toEqual([
			"Adam",
			"Bára",
			"Cyril",
		])
		expect(doubles.matchCount).toBe(1)
		expect(doubles.rows).toHaveLength(4)
	})
})

describe("get_month_leaderboard", () => {
	const name = "get_month_leaderboard"

	it("counts from the start of this month in Prague", async () => {
		const month = await callTool<MonthLeaderboard>({ token, name })

		expect(month.matchCount).toBe(1)
		expect(month.rows).toMatchObject([
			{ rank: 1, name: "Cyril", won: 1, lost: 0 },
			{ rank: 2, name: "Adam", won: 0, lost: 1 },
		])
		expect(month.idle).toEqual(["Bára"])
		expect(
			new Date(month.since).toLocaleString("sv", { timeZone: "Europe/Prague" }),
		).toMatch(/-01 00:00:00$/)
	})

	it("counts from another time when given one", async () => {
		const since = iso(OLD + 1)
		const month = await callTool<MonthLeaderboard>({
			token,
			name,
			args: { since },
		})

		expect(month.matchCount).toBe(2)
		expect(month.since).toBe(since)
	})

	it("says what is wrong with a time out of range", async () => {
		expect(
			await refusedTool({
				token,
				name,
				args: { since: "2019-12-31T00:00:00Z" },
			}),
		).toContain("2020")
		expect(
			await refusedTool({
				token,
				name,
				args: { since: iso(Date.now() + 2 * DAY_MS) },
			}),
		).toContain("future")
	})
})

describe("get_elo_history", () => {
	const name = "get_elo_history"

	it("gives each player's newest ratings, oldest first", async () => {
		const { players, notPlayed } = await callTool<EloHistory>({
			token,
			name,
			args: { last: 2 },
		})
		const adam = players.find((player) => player.name === "Adam")!

		expect(players).toHaveLength(3)
		expect(notPlayed).toEqual([])
		expect(adam.matchCount).toBe(3)
		expect(adam.points).toHaveLength(2)
		expect(adam.points[0]!.playedAt).toBe(iso(OLD + 1))
		expect(adam.points[1]!.rating).toBeLessThan(adam.points[0]!.rating)
	})

	it("narrows to the players asked for and names those without a match", async () => {
		const { players, notPlayed } = await callTool<EloHistory>({
			token,
			name,
			args: { players: ["bara", "Dana", ids.Bára] },
		})

		expect(players.map((player) => player.playerId)).toEqual([ids.Bára])
		expect(players[0]!.points).toHaveLength(2)
		expect(notPlayed).toEqual(["Dana"])
	})
})

describe("get_position_elo", () => {
	it("ranks defenders and attackers of 2v2 apart", async () => {
		const { defense, attack } = await callTool<PositionElo>({
			token,
			name: "get_position_elo",
		})

		expect(defense.map((row) => row.name)).toEqual(["Adam", "Cyril"])
		expect(attack.map((row) => row.name)).toEqual(["Bára", "Dana"])
	})
})

describe("get_player_profile", () => {
	const name = "get_player_profile"

	it("shows one league of a player given by name or id", async () => {
		const byName = await callTool<Profile>({
			token,
			name,
			args: { player: "adam" },
		})
		const byId = await callTool<Profile>({
			token,
			name,
			args: { player: ids.Adam, mode: "2v2" },
		})

		expect(byName).toMatchObject({
			playerId: ids.Adam,
			mode: "1v1",
			played: 3,
			won: 2,
		})
		expect(byName.recent[1]!.playedAt).toBe(iso(OLD + 1))
		expect(byId).toMatchObject({ mode: "2v2", played: 1, won: 1 })
	})

	it("refuses a player who does not exist", async () => {
		expect(
			await refusedTool({ token, name, args: { player: "Nobody" } }),
		).toContain('No player called "Nobody"')
		expect(
			await refusedTool({
				token,
				name,
				args: { player: crypto.randomUUID() },
			}),
		).toBe("This player doesn't exist.")
	})
})
