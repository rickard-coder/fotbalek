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
	signInMember,
} from "../../__support__/test-app"

type Seat = { id: string; name: string; role: "defense" | "attack" | null }
type Live = {
	id: string
	mode: string
	status: "live" | "paused" | "finished"
	scoreBlue: number
	scoreOrange: number
	blue: Seat[]
	orange: Seat[]
	ratingChanges: { change: number }[] | null
}
type LiveList = { running: Live | null; paused: Live[] }
type Home = LiveList & {
	lastMatch: { id: string; ratingChange: { blue: number } } | null
	leaderboard: { name: string }[]
}

let token: string
let strangerToken: string

const namesOf = (seats: Seat[]) => seats.map(({ name }) => name)
const call = <Result = Live>(name: string, args?: Record<string, unknown>) =>
	callTool<Result>({ token, name, args })
const refused = (name: string, args?: Record<string, unknown>) =>
	refusedTool({ token, name, args })
const start = (blue: string[], orange: string[]) =>
	call("start_live_match", { blue, orange })
const scored = ({ scoreBlue, scoreOrange }: Live) => [scoreBlue, scoreOrange]

const win = async () => {
	let match = await call("score_goal", { side: "blue" })
	while (match.status === "live") {
		match = await call("score_goal", { side: "blue" })
	}
	return match
}

beforeAll(async () => {
	await applyTestMigrations()
	const admin = await signInAdmin()
	const member = await signInMember({ adminCookie: admin.cookie, name: "Petr" })
	const stranger = await signInMember({
		adminCookie: admin.cookie,
		name: "Cizinec",
	})
	for (const name of ["Jana", "Eva", "Adam"]) {
		await apiRequest({
			path: "/api/players",
			method: "POST",
			cookie: admin.cookie,
			body: { name },
		})
	}
	token = await connectAgent({ cookie: member.cookie })
	strangerToken = await connectAgent({ cookie: stranger.cookie })
})

// The tests of this file follow one evening at the table, in order.
describe("before any match", () => {
	it("says that nothing runs, is paused or was played", async () => {
		expect(await call("list_live_matches")).toEqual({
			running: null,
			paused: [],
		})
		expect(await call<Home>("get_home")).toMatchObject({ lastMatch: null })
		expect(await refused("score_goal", { side: "blue" })).toBe(
			"No match is running. No match is paused.",
		)
		expect(await refused("resume_match")).toBe("No match is paused.")
		expect(await refused("rematch")).toBe("No match has been played yet.")
	})
})

describe("a live match", () => {
	it("is scored without naming it", async () => {
		const match = await start(["Petr", "Adam"], ["Jana", "Eva"])
		expect(match).toMatchObject({ mode: "2v2", status: "live" })

		await call("score_goal", { side: "blue" })
		await call("score_goal", { side: "orange" })
		expect(scored(await call("score_goal", { side: "orange" }))).toEqual([1, 2])
		expect(scored(await call("remove_goal", { side: "blue" }))).toEqual([0, 2])
		expect(scored(await call("undo_last_goal"))).toEqual([0, 1])
		expect(await call("get_live_match")).toMatchObject({
			id: match.id,
			scoreOrange: 1,
		})
	})

	it("lets a pair trade positions", async () => {
		const { blue } = await call("swap_positions", { side: "blue" })

		expect(blue.map(({ name, role }) => [name, role])).toEqual([
			["Adam", "defense"],
			["Petr", "attack"],
		])
	})

	it("is not driven by somebody outside it", async () => {
		expect(
			await refusedTool({
				token: strangerToken,
				name: "score_goal",
				args: { side: "blue" },
			}),
		).toBe(
			"Only its players, whoever started it or an admin can control this match.",
		)
		expect(await refused("score_goal", { side: "red" })).toContain("side")
	})

	it("is paused, listed in the refusal, and resumed", async () => {
		const paused = await call("pause_match")
		expect(paused.status).toBe("paused")
		expect(await refused("undo_last_goal")).toBe(
			`No match is running. Paused: Adam + Petr 0:1 Jana + Eva (${paused.id}).`,
		)
		expect(await call("resume_match")).toMatchObject({
			id: paused.id,
			status: "live",
		})
	})

	it("finishes with the winning goal, which can be taken back", async () => {
		const finished = await win()
		expect(scored(finished)).toEqual([10, 1])
		expect(finished.status).toBe("finished")
		expect(finished.ratingChanges).toHaveLength(4)
		expect(await refused("undo_last_goal", { matchId: finished.id })).toBe(
			"This match is over.",
		)

		const reopened = await call("reopen_match", { matchId: finished.id })
		expect(reopened.status).toBe("live")
		expect(scored(reopened)).toEqual([9, 1])
		await win()
	})
})

describe("home and rematch", () => {
	it("shows the last match and the league's table", async () => {
		const home = await call<Home>("get_home", { league: "2v2" })

		expect(home).toMatchObject({ running: null, paused: [] })
		expect(home.lastMatch?.ratingChange.blue).toBeGreaterThan(0)
		expect(home.leaderboard).toHaveLength(4)
	})

	it("starts where the pairs finished, on either side", async () => {
		const same = await call("rematch")
		expect(namesOf(same.blue)).toEqual(["Adam", "Petr"])
		expect(namesOf(same.orange)).toEqual(["Jana", "Eva"])
		expect(await call("rematch", { swapSides: true })).toMatchObject({
			id: same.id,
		})

		await call("pause_match")
		const { lastMatch } = await call<Home>("get_home")
		const swapped = await call("rematch", {
			matchId: lastMatch!.id,
			swapSides: true,
		})
		expect(namesOf(swapped.blue)).toEqual(["Jana", "Eva"])
		expect(namesOf(swapped.orange)).toEqual(["Adam", "Petr"])
	})
})

describe("more unfinished matches", () => {
	it("have to be named when it is not clear which one", async () => {
		// The first rematch is still paused, the second is paused by this start.
		const third = await start(["Petr"], ["Jana"])
		const { running, paused } = await call<LiveList>("list_live_matches")
		expect(running?.id).toBe(third.id)
		expect(paused).toHaveLength(2)

		expect(await refused("resume_match")).toMatch(/^More than one match/)
		const resumed = await call("resume_match", { matchId: paused[1]!.id })
		expect(resumed.status).toBe("live")
	})

	it("are cancelled one by one", async () => {
		const { running, paused } = await call<LiveList>("list_live_matches")
		expect(
			await refusedTool({ token: strangerToken, name: "cancel_live_match" }),
		).toMatch(/^Only its players/)
		expect(await call("cancel_live_match")).toEqual({
			changeId: expect.any(String),
		})
		expect(await refused("cancel_live_match")).toMatch(/^No match is running/)
		await call("cancel_live_match", { matchId: paused[0]!.id })

		const left = await call<LiveList>("list_live_matches")
		expect(left.running).toBeNull()
		expect(left.paused.map(({ id }) => id)).toEqual([paused[1]!.id])
		expect(left.paused.map(({ id }) => id)).not.toContain(running!.id)
	})
})

describe("setting a match up", () => {
	it("draws all four players into two pairs", async () => {
		const drawn = await call<{
			blue: Seat[]
			orange: Seat[]
			winChance: { blue: number; orange: number }
		}>("draw_teams", { players: ["Petr", "Jana", "Eva", "Adam"] })

		expect([drawn.blue.length, drawn.orange.length]).toEqual([2, 2])
		expect(namesOf([...drawn.blue, ...drawn.orange]).toSorted()).toEqual([
			"Adam",
			"Eva",
			"Jana",
			"Petr",
		])
		expect(drawn.winChance.blue + drawn.winChance.orange).toBe(100)
		expect(
			await refused("draw_teams", { players: ["Petr", "Petr", "Eva", "Adam"] }),
		).toBe("The same player is listed twice.")
	})

	it("tells the chances in the league of that mode", async () => {
		const chance = (blue: string[], orange: string[]) =>
			call("get_win_chance", { blue, orange })

		// No 1v1 was finished, so both count as new.
		expect(await chance(["Petr"], ["Jana"])).toEqual({
			mode: "1v1",
			blue: 50,
			orange: 50,
		})
		const pairs = (await chance(
			["Petr", "Adam"],
			["Jana", "Eva"],
		)) as unknown as {
			blue: number
		}
		expect(pairs.blue).toBeGreaterThan(50)
	})
})
