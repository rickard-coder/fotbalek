import { env } from "cloudflare:workers"
import { desc } from "drizzle-orm"
import { beforeAll, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
	signInMember,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { change } from "../db/schema"
import type { Viewer } from "../domain/permissions"
import { isSnapshotEntity, type Snapshot } from "../history/snapshots"
import {
	accountsFor,
	changeFactsOf,
	undoVerdict,
} from "../history/undo-permission"
import { versionKey, versionsOf } from "../history/versions-of"
import { listHistory } from "./list-history"

type ApiUser = { cookie: string; userId: string }

const DAY_MS = 24 * 60 * 60 * 1000

const db = getDb(env)
let admin: ApiUser
let eva: ApiUser & { playerId: string }
let ivan: ApiUser & { playerId: string }

const send = async (
	cookie: string,
	path: string,
	method: string,
	body: unknown,
) => {
	const response = await apiRequest({ path, method, cookie, body })
	if (!response.ok) throw new Error(await response.text())
	return response.json<{ id: string }>()
}

// One change of each kind the undo rule judges differently.
beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	eva = await signInMember({ adminCookie: admin.cookie, name: "Eva" })
	ivan = await signInMember({ adminCookie: admin.cookie, name: "Ivan" })
	const player = async (name: string) =>
		(await send(admin.cookie, "/api/players", "POST", { name })).id
	const guest = await player("Host")
	const twin = await player("Dvojník")
	const fresh = await send(eva.cookie, "/api/matches", "POST", {
		mode: "1v1",
		blue: [eva.playerId],
		orange: [guest],
		scoreBlue: 10,
		scoreOrange: 4,
	})
	await send(eva.cookie, `/api/matches/${fresh.id}`, "PATCH", {
		scoreOrange: 6,
		version: 1,
	})
	await send(admin.cookie, "/api/matches", "POST", {
		mode: "1v1",
		blue: [ivan.playerId],
		orange: [guest],
		scoreBlue: 10,
		scoreOrange: 2,
		playedAt: Date.now() - 10 * DAY_MS,
	})
	await send(eva.cookie, "/api/tournaments", "POST", {
		name: "Pohár",
		format: "round_robin",
		mode: "1v1",
		entrants: [{ players: [eva.playerId] }, { players: [guest] }],
	})
	await send(admin.cookie, `/api/players/${twin}/merge`, "POST", {
		intoId: ivan.playerId,
	})
})

it("judges undo from the fields it reads exactly as from the whole snapshots", async () => {
	const rows = await db
		.select()
		.from(change)
		.orderBy(desc(change.at), desc(change.id))
	const facts = rows.map(changeFactsOf)
	const accounts = await accountsFor({ db, rows: facts })
	const versions = await versionsOf({
		db,
		refs: rows.filter((row) => isSnapshotEntity(row.entity)),
	})
	const viewers: Viewer[] = [
		{ id: eva.userId, playerId: eva.playerId, role: "member" },
		{ id: ivan.userId, playerId: ivan.playerId, role: "member" },
		{ id: admin.userId, playerId: null, role: "admin" },
	]

	for (const viewer of viewers) {
		const listed = await listHistory({ db, viewer })
		const expected = rows.map((row, index) => {
			const undoable =
				row.revertedAt === null &&
				isSnapshotEntity(row.entity) &&
				row.after !== null &&
				versions.get(versionKey(row)) === (row.after as Snapshot).version
			return {
				id: row.id,
				undoable,
				canUndo:
					undoable &&
					undoVerdict({ viewer, row: facts[index]!, accounts, now: Date.now() })
						.ok,
			}
		})

		expect(
			listed.map(({ id, undoable, canUndo }) => ({ id, undoable, canUndo })),
		).toEqual(expected)
	}
})

it("covers changes some viewers may undo and others may not", async () => {
	const forEva = await listHistory({
		db,
		viewer: { id: eva.userId, playerId: eva.playerId, role: "member" },
	})

	expect(forEva.some((item) => item.canUndo)).toBe(true)
	expect(forEva.some((item) => item.undoable && !item.canUndo)).toBe(true)
})
