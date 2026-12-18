import { beforeAll, describe, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
} from "../__support__/test-app"
import { EARLIEST_PLAYED_AT as AT } from "../domain/played-at"

type Point = {
	playerId: string
	matchId: string
	playedAt: number
	rating: number
}

type EloHistoryBody = {
	players: { playerId: string; name: string }[]
	points: Point[]
}

type LeaderboardBody = { rows: { playerId: string; rating: number }[] }

const ids: Record<string, string> = {}
const matchIds: string[] = []
let admin: { cookie: string; userId: string }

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

const get = async <Body>(path: string) =>
	(await apiRequest({ path })).json<Body>()

const record = (blue: string[], orange: string[], playedAt: number) =>
	send("/api/matches", "POST", {
		mode: blue.length === orange.length ? "1v1" : "2v1",
		blue,
		orange,
		scoreBlue: 10,
		scoreOrange: 4,
		playedAt,
	})

const eloHistory = (mode = "1v1") =>
	get<EloHistoryBody>(`/api/elo-history?mode=${mode}`)

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	for (const name of ["Adam", "Bára", "Cyril"]) {
		ids[name] = (await send("/api/players", "POST", { name })).id
	}
	matchIds.push((await record([ids.Adam!], [ids.Bára!], AT + 1_000)).id)
	matchIds.push((await record([ids.Adam!], [ids.Bára!], AT + 2_000)).id)
})

describe("elo history", () => {
	it("defaults to the 1 na 1 league", async () => {
		expect(await get<EloHistoryBody>("/api/elo-history")).toEqual(
			await eloHistory("1v1"),
		)
		expect(await eloHistory("2v2")).toEqual({ players: [], points: [] })
	})

	it("returns the rating after every match of the league, player by player", async () => {
		const body = await eloHistory()

		expect(body.players.map((player) => player.name).toSorted()).toEqual([
			"Adam",
			"Bára",
		])
		expect(body.points).toHaveLength(4)
		const adam = body.points.filter((point) => point.playerId === ids.Adam)
		expect(adam.map((point) => point.matchId)).toEqual(matchIds)
		expect(adam.map((point) => point.playedAt)).toEqual([
			AT + 1_000,
			AT + 2_000,
		])
		expect(adam[0]!.rating).toBe(1031)
		const { rows } = await get<LeaderboardBody>("/api/leaderboard?mode=1v1")
		for (const player of body.players) {
			const last = body.points
				.filter((point) => point.playerId === player.playerId)
				.at(-1)
			const row = rows.find((found) => found.playerId === player.playerId)
			expect(last?.rating).toBe(row?.rating)
		}
	})

	it("draws a 2 na 1 match in its own league only", async () => {
		const before = await eloHistory()

		const { id } = await record(
			[ids.Adam!],
			[ids.Bára!, ids.Cyril!],
			AT + 3_000,
		)

		const after = await eloHistory()
		expect(after).toEqual(before)
		expect(after.players.map((player) => player.playerId)).not.toContain(
			ids.Cyril,
		)
		const handicap = await eloHistory("2v1")
		expect(handicap.players.map((player) => player.name).toSorted()).toEqual([
			"Adam",
			"Bára",
			"Cyril",
		])
		expect(handicap.points.map((point) => point.matchId)).toEqual([id, id, id])
	})

	it("drops a hidden player and their points", async () => {
		await send(`/api/players/${ids.Bára}`, "DELETE")

		const body = await eloHistory()

		expect(body.players.map((player) => player.name)).toEqual(["Adam"])
		expect(body.points.every((point) => point.playerId === ids.Adam)).toBe(true)
	})
})
