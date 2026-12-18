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

type Row = { playerId: string; name: string; rating: number; played: number }

type EloPositionsBody = { defense: Row[]; attack: Row[] }

type RoleSwap = {
	side: "blue" | "orange"
	scoreBlue: number
	scoreOrange: number
}

type RecordParams = {
	blue: string[]
	orange: string[]
	scoreBlue?: number
	scoreOrange?: number
	playedAt: number
	roleSwaps?: RoleSwap[]
}

const db = getDb(env)
const ids: Record<string, string> = {}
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

const record = ({
	blue,
	orange,
	scoreBlue = 10,
	scoreOrange = 4,
	...rest
}: RecordParams) =>
	send("/api/matches", "POST", {
		mode:
			blue.length !== orange.length ? "2v1" : blue.length === 2 ? "2v2" : "1v1",
		blue,
		orange,
		scoreBlue,
		scoreOrange,
		...rest,
	})

const eloPositions = async () =>
	(await apiRequest({ path: "/api/elo-positions" })).json<EloPositionsBody>()

const EMPTY: EloPositionsBody = { defense: [], attack: [] }

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	for (const name of ["Adam", "Bára", "Cyril", "Dana", "Emil"]) {
		ids[name] = (await send("/api/players", "POST", { name })).id
	}
})

describe("elo by position", () => {
	it("is empty before any 2 na 2 match with positions", async () => {
		expect(await eloPositions()).toEqual(EMPTY)
	})

	it("ignores a 1 na 1 and an old 2 na 2 that has no positions", async () => {
		await record({
			blue: [ids.Adam!],
			orange: [ids.Bára!],
			playedAt: AT + 1_000,
		})
		const old = await record({
			blue: [ids.Adam!, ids.Bára!],
			orange: [ids.Cyril!, ids.Dana!],
			playedAt: AT + 2_000,
		})
		// Matches from before positions existed have no roles. Nothing reads the
		// ranking between the recording and this, so its cache is not stale.
		await db
			.update(matchPlayer)
			.set({ role: null })
			.where(eq(matchPlayer.matchId, old.id))

		expect(await eloPositions()).toEqual(EMPTY)
	})

	it("rates each player under the position they held for more goals", async () => {
		const first = await record({
			blue: [ids.Adam!, ids.Bára!],
			orange: [ids.Cyril!, ids.Dana!],
			playedAt: AT + 3_000,
		})
		// Bára starts in Obrana but swaps at 1:1, so she ends up in Útok for most goals.
		const second = await record({
			blue: [ids.Bára!, ids.Adam!],
			orange: [ids.Cyril!, ids.Dana!],
			scoreOrange: 6,
			playedAt: AT + 4_000,
			roleSwaps: [{ side: "blue", scoreBlue: 1, scoreOrange: 1 }],
		})

		const lineup = {
			blue: [`${ids.Adam}:defense`, `${ids.Bára}:attack`],
			orange: [`${ids.Cyril}:defense`, `${ids.Dana}:attack`],
		}
		const { ratings } = computeRatings({
			matches: [
				finishedMatch({
					id: first.id,
					playedAt: AT + 3_000,
					...lineup,
					scoreOrange: 4,
				}),
				finishedMatch({
					id: second.id,
					playedAt: AT + 4_000,
					...lineup,
					scoreOrange: 6,
				}),
			],
		})
		const row = (name: string, role: string) => ({
			playerId: ids[name],
			name,
			rating: Math.round(ratings.get(`${ids[name]}:${role}`)!),
			played: 2,
		})
		const body = await eloPositions()
		expect(body).toEqual({
			defense: [row("Adam", "defense"), row("Cyril", "defense")],
			attack: [row("Bára", "attack"), row("Dana", "attack")],
		})
		expect(body.defense[0]!.rating).toBeGreaterThan(1000)
		expect(body.defense[1]!.rating).toBeLessThan(1000)
	})

	it("leaves out a 2 na 1 match", async () => {
		const before = await eloPositions()

		await record({
			blue: [ids.Emil!],
			orange: [ids.Cyril!, ids.Dana!],
			playedAt: AT + 5_000,
		})

		expect(await eloPositions()).toEqual(before)
	})

	it("drops a hidden player", async () => {
		await send(`/api/players/${ids.Cyril}`, "DELETE")

		const body = await eloPositions()

		expect(body.defense.map((row) => row.name)).toEqual(["Adam"])
		expect(body.attack.map((row) => row.name)).toEqual(["Bára", "Dana"])
	})
})
