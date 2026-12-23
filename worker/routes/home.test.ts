import { beforeAll, describe, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
} from "../__support__/test-app"
import { EARLIEST_PLAYED_AT as AT } from "../domain/played-at"

type Seat = { id: string; name: string; role: "defense" | "attack" | null }

type LastMatch = {
	id: string
	mode: string
	playedAt: number
	scoreBlue: number
	scoreOrange: number
	blue: Seat[]
	orange: Seat[]
	roleSwaps: { side: string; scoreBlue: number; scoreOrange: number }[]
	ratingChange: { blue: number; orange: number } | null
	rematchable: boolean
}

type HomeBody = { lastMatch: LastMatch | null }

let admin: { cookie: string; userId: string }
const ids: Record<string, string> = {}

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

const lastMatch = async () =>
	(await (await apiRequest({ path: "/api/home" })).json<HomeBody>()).lastMatch

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	for (const name of ["Tereza Nová", "Ondra", "Filip Malý", "Adam"]) {
		ids[name.split(" ")[0]!] = (await send("/api/players", "POST", { name })).id
	}
})

describe("the last match on the home page", () => {
	let doubles: string

	it("is null before any match is finished", async () => {
		const live = await send("/api/live", "POST", {
			mode: "1v1",
			blue: [ids.Tereza],
			orange: [ids.Ondra],
		})

		expect(await lastMatch()).toBeNull()
		await send(`/api/live/${live.id}/cancel`, "POST")
	})

	it("is the newest finished match, with its starting positions and ELO change", async () => {
		await send("/api/matches", "POST", {
			mode: "1v1",
			blue: [ids.Tereza],
			orange: [ids.Ondra],
			scoreBlue: 10,
			scoreOrange: 2,
			playedAt: AT + 1_000,
		})
		doubles = (
			await send("/api/matches", "POST", {
				mode: "2v2",
				blue: [ids.Tereza, ids.Ondra],
				orange: [ids.Filip, ids.Adam],
				scoreBlue: 7,
				scoreOrange: 10,
				playedAt: AT + 2_000,
				roleSwaps: [{ side: "orange", scoreBlue: 3, scoreOrange: 3 }],
			})
		).id

		// New to 2 na 2, both pairs expect 0.5, so 7:10 moves 32 × ln 4 / 2.
		const change = Math.round(16 * Math.log(4))
		expect(await lastMatch()).toEqual({
			id: doubles,
			mode: "2v2",
			playedAt: AT + 2_000,
			scoreBlue: 7,
			scoreOrange: 10,
			blue: [
				{ id: ids.Tereza, name: "Tereza Nová", role: "defense" },
				{ id: ids.Ondra, name: "Ondra", role: "attack" },
			],
			orange: [
				{ id: ids.Filip, name: "Filip Malý", role: "defense" },
				{ id: ids.Adam, name: "Adam", role: "attack" },
			],
			roleSwaps: [{ side: "orange", scoreBlue: 3, scoreOrange: 3 }],
			ratingChange: { blue: -change, orange: change },
			rematchable: true,
		})
	})

	it("skips a newer tournament match", async () => {
		const cup = await send("/api/tournaments", "POST", {
			name: "Pohár",
			format: "round_robin",
			mode: "1v1",
			entrants: [{ players: [ids.Filip] }, { players: [ids.Adam] }],
		})
		await send("/api/matches", "POST", {
			mode: "1v1",
			blue: [ids.Filip],
			orange: [ids.Adam],
			scoreBlue: 10,
			scoreOrange: 4,
			playedAt: AT + 3_000,
			tournamentId: cup.id,
		})

		expect(await lastMatch()).toMatchObject({ id: doubles })
	})

	it("skips a newer match that was deleted", async () => {
		const newer = await send("/api/matches", "POST", {
			mode: "2v1",
			blue: [ids.Tereza],
			orange: [ids.Filip, ids.Adam],
			scoreBlue: 10,
			scoreOrange: 8,
			playedAt: AT + 4_000,
		})
		expect(await lastMatch()).toMatchObject({ id: newer.id, mode: "2v1" })

		await send(`/api/matches/${newer.id}`, "DELETE")

		expect(await lastMatch()).toMatchObject({ id: doubles })
	})

	it("follows an edited score", async () => {
		const { ratingChange } = (await lastMatch())!

		await send(`/api/matches/${doubles}`, "PATCH", {
			scoreBlue: 8,
			version: 1,
		})

		const edited = (await lastMatch())!
		expect(edited.scoreBlue).toBe(8)
		expect(edited.ratingChange).toEqual({
			blue: -Math.round(16 * Math.log(3)),
			orange: Math.round(16 * Math.log(3)),
		})
		expect(edited.ratingChange).not.toEqual(ratingChange)
	})

	it("is the same whichever league the page shows", async () => {
		const response = await apiRequest({ path: "/api/home?mode=2v1" })

		expect((await response.json<HomeBody>()).lastMatch).toEqual(
			await lastMatch(),
		)
	})

	it("offers no rematch once a player of the match is hidden", async () => {
		await send(`/api/players/${ids.Adam}`, "DELETE")

		expect(await lastMatch()).toMatchObject({ rematchable: false })
	})
})
