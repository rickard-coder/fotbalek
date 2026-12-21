import { createExecutionContext } from "cloudflare:test"
import { env } from "cloudflare:workers"
import { and, eq } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { change, match } from "../db/schema"
import worker from "../index"
import { NOTHING_RUNNING, TABLE_DENIED, TABLE_NAME, TABLE_OFF } from "./table"

type Side = "blue" | "orange"

const db = getDb(env)
let admin: { cookie: string; userId: string }
const ids: Record<string, string> = {}

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	for (const name of ["Tereza", "Ondra", "Filip", "Adam"]) {
		const response = await apiRequest({
			path: "/api/players",
			method: "POST",
			cookie: admin.cookie,
			body: { name },
		})
		ids[name] = (await response.json<{ id: string }>()).id
	}
})

const started = async (blue: string, orange: string) => {
	const response = await apiRequest({
		path: "/api/live",
		method: "POST",
		cookie: admin.cookie,
		body: { mode: "1v1", blue: [ids[blue]!], orange: [ids[orange]!] },
	})
	if (response.status !== 201) throw new Error(await response.text())
	return (await response.json<{ id: string }>()).id
}

const pause = (id: string) =>
	apiRequest({
		path: `/api/live/${id}/pause`,
		method: "POST",
		cookie: admin.cookie,
	})

type TableParams = {
	action: "goal" | "remove-goal"
	side: Side
	token?: string | null
	cookie?: string
	tableToken?: string
}

// A device request: no browser origin, no cookie, just the bearer token.
const fromTable = ({
	action,
	side,
	token = "test-table-token",
	cookie,
	tableToken = env.TABLE_TOKEN,
}: TableParams) => {
	const headers = new Headers({ "content-type": "application/json" })
	if (token !== null) headers.set("authorization", `Bearer ${token}`)
	if (cookie) headers.set("cookie", cookie)
	return worker.fetch(
		new Request(new URL(`/api/table/${action}`, env.APP_URL), {
			method: "POST",
			headers,
			body: JSON.stringify({ side }),
		}),
		{ ...env, TABLE_TOKEN: tableToken },
		createExecutionContext(),
	)
}

const matchRow = (id: string) =>
	db.select().from(match).where(eq(match.id, id)).get()

describe("table device", () => {
	it("does not exist without TABLE_TOKEN", async () => {
		const response = await fromTable({
			action: "goal",
			side: "blue",
			tableToken: "",
		})

		expect(response.status).toBe(404)
		expect(await response.json()).toEqual({ message: TABLE_OFF })
	})

	it("refuses a missing or wrong token, a session cookie included", async () => {
		const id = await started("Tereza", "Ondra")

		const responses = [
			await fromTable({ action: "goal", side: "blue", token: null }),
			await fromTable({ action: "goal", side: "blue", token: "wrong" }),
			await fromTable({
				action: "goal",
				side: "blue",
				token: null,
				cookie: admin.cookie,
			}),
		]

		for (const response of responses) {
			expect(response.status).toBe(401)
			expect(await response.json()).toEqual({ message: TABLE_DENIED })
		}
		expect(await matchRow(id)).toMatchObject({ scoreBlue: 0 })
	})

	it("scores in the running match and shows the table in the history", async () => {
		const id = await started("Tereza", "Ondra")

		const response = await fromTable({ action: "goal", side: "orange" })

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			id,
			scoreBlue: 0,
			scoreOrange: 1,
			goalLog: ["orange"],
		})
		await fromTable({ action: "goal", side: "blue" })
		expect(await matchRow(id)).toMatchObject({ scoreBlue: 1, scoreOrange: 1 })
	})

	it("takes back the last goal of that side", async () => {
		const id = await started("Filip", "Adam")
		await fromTable({ action: "goal", side: "blue" })
		await fromTable({ action: "goal", side: "orange" })

		const response = await fromTable({ action: "remove-goal", side: "blue" })

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			id,
			scoreBlue: 0,
			scoreOrange: 1,
			goalLog: ["orange"],
		})
		const empty = await fromTable({ action: "remove-goal", side: "blue" })
		expect(empty.status).toBe(409)
	})

	it("leaves a paused match alone", async () => {
		const id = await started("Tereza", "Adam")
		await pause(id)

		const response = await fromTable({ action: "goal", side: "blue" })

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: NOTHING_RUNNING })
		expect(await matchRow(id)).toMatchObject({
			status: "paused",
			scoreBlue: 0,
		})
	})

	it("records the finishing goal as the table, for the one who started", async () => {
		const id = await started("Ondra", "Filip")
		await db
			.update(match)
			.set({ scoreBlue: 9, goalLog: Array<Side>(9).fill("blue") })
			.where(eq(match.id, id))

		const response = await fromTable({ action: "goal", side: "blue" })

		expect(response.status).toBe(200)
		expect(await matchRow(id)).toMatchObject({
			status: "finished",
			scoreBlue: 10,
		})
		const finished = await db
			.select()
			.from(change)
			.where(and(eq(change.entity, "match"), eq(change.entityId, id)))
			.orderBy(change.at)
		expect(finished.at(-1)).toMatchObject({
			actorUserId: admin.userId,
			actorName: TABLE_NAME,
		})
	})

	it("refuses a side that is not blue or orange", async () => {
		await started("Filip", "Ondra")

		const response = await fromTable({
			action: "goal",
			side: "green" as Side,
		})

		expect(response.status).toBe(400)
	})
})
