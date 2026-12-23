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
import { PLAYER_ONLY } from "../../domain/permissions"

type Change = {
	id: string
	at: string
	actorName: string
	summary: string
	action: string
	undoable: boolean
	canUndo: boolean
}

const PAGE_SIZE = 50

let admin: string
let member: string

const listHistory = (token: string, args = {}) =>
	callTool<Change[]>({ token, name: "list_history", args })

const addPlayer = async (cookie: string, name: string) => {
	const response = await apiRequest({
		path: "/api/players",
		method: "POST",
		cookie,
		body: { name },
	})
	if (!response.ok) throw new Error(await response.text())
	return response.json<{ id: string; version: number }>()
}

beforeAll(async () => {
	await applyTestMigrations()
	const signedIn = await signInAdmin()
	const petr = await signInMember({
		adminCookie: signedIn.cookie,
		name: "Petr",
	})
	admin = await connectAgent({ cookie: signedIn.cookie })
	member = await connectAgent({ cookie: petr.cookie })
	// The admin renames Petr's player, so only the admin and Petr may undo it.
	const jana = await signInMember({
		adminCookie: signedIn.cookie,
		name: "Jana",
	})
	const renamed = await apiRequest({
		path: `/api/players/${jana.playerId}`,
		method: "PATCH",
		cookie: signedIn.cookie,
		body: { name: "Janička", version: 1 },
	})
	if (!renamed.ok) throw new Error(await renamed.text())
	for (let count = 0; count < PAGE_SIZE; count++) {
		await addPlayer(signedIn.cookie, `Host ${count}`)
	}
})

describe("list_history", () => {
	it("pages from the newest change to older ones", async () => {
		const first = await listHistory(admin)
		const last = first.at(-1)!
		const second = await listHistory(admin, {
			before: last.at,
			beforeId: last.id,
		})

		expect(first).toHaveLength(PAGE_SIZE)
		expect(first[0]).toMatchObject({
			actorName: "Admin",
			action: "create",
			undoable: true,
			canUndo: true,
		})
		expect(second[0]!.summary).toContain("Janička")
		const seen = [...first, ...second].map(({ id }) => id)
		expect(new Set(seen).size).toBe(seen.length)
	})

	it("refuses half of a page cursor instead of starting over", async () => {
		expect(
			await refusedTool({
				token: admin,
				name: "list_history",
				args: { beforeId: "x" },
			}),
		).toContain("before")
	})
})

describe("undo_change", () => {
	const name = "undo_change"

	it("takes a change back, and the undo too", async () => {
		const [created] = await listHistory(member)
		const undone = await callTool<Change>({
			token: member,
			name,
			args: { changeId: created!.id },
		})

		expect(undone).toEqual({
			id: expect.any(String),
			at: expect.stringMatching(/Z$/),
			actorName: "Petr",
			summary: `Undone: ${created!.summary}`,
			action: "undo",
		})
		const redone = await callTool<Change>({
			token: member,
			name,
			args: { changeId: undone.id },
		})
		expect(redone.action).toBe("undo")
	})

	it("refuses a member somebody else's account", async () => {
		const history = await listHistory(member, {
			before: (await listHistory(member)).at(-1)!.at,
		})
		const rename = history.find(({ summary }) => summary.includes("Janička"))!

		expect(rename).toMatchObject({ undoable: true, canUndo: false })
		expect(
			await refusedTool({ token: member, name, args: { changeId: rename.id } }),
		).toBe(PLAYER_ONLY)
	})

	it("refuses a change that does not exist", async () => {
		expect(
			await refusedTool({ token: admin, name, args: { changeId: "nope" } }),
		).toBe("This change doesn't exist.")
	})
})
