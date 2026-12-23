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
import { STALE_VERSION } from "../../history/refuse-conflict"

type Listed = { id: string; name: string; version: number; hasAccount: boolean }

let admin: Awaited<ReturnType<typeof signInAdmin>>
let petr: Awaited<ReturnType<typeof signInMember>>
let adminToken: string
let token: string

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	petr = await signInMember({ adminCookie: admin.cookie, name: "Petr" })
	adminToken = await connectAgent({ cookie: admin.cookie })
	token = await connectAgent({ cookie: petr.cookie })
})

const added = (name: string) =>
	callTool<Listed>({ token, name: "add_player", args: { name } })

const listed = async (name: string) =>
	(await callTool<Listed[]>({ token, name: "list_players" })).find(
		(player) => player.name === name,
	)

const undo = (changeId: string) =>
	apiRequest({
		path: `/api/history/${changeId}/undo`,
		method: "POST",
		cookie: petr.cookie,
	})

const recordWin = async (winner: string, loser: string) => {
	const response = await apiRequest({
		path: "/api/matches",
		method: "POST",
		cookie: admin.cookie,
		body: {
			mode: "1v1",
			blue: [winner],
			orange: [loser],
			scoreBlue: 10,
			scoreOrange: 4,
		},
	})
	if (!response.ok) throw new Error(await response.text())
	const { id } = await response.json<{ id: string }>()
	return id
}

const bluePlayerOf = async (matchId: string) => {
	const response = await apiRequest({ path: "/api/matches" })
	const matches =
		await response.json<{ id: string; blue: { id: string }[] }[]>()
	return matches.find(({ id }) => id === matchId)!.blue[0]!.id
}

describe("add_player", () => {
	it("adds a player without an account", async () => {
		const player = await added("  Nový   Hráč ")

		expect(player).toEqual({
			id: expect.any(String),
			name: "Nový Hráč",
			version: 1,
		})
		expect(await listed("Nový Hráč")).toEqual({ ...player, hasAccount: false })
	})

	it("refuses a taken, an empty and a too long name", async () => {
		const refused = (name: string) =>
			refusedTool({ token, name: "add_player", args: { name } })

		expect(await refused("petr")).toBe("The name Petr is taken.")
		expect(await refused("  ")).toBe("Enter a name.")
		expect(await refused("a".repeat(41))).toBe(
			"A name can have at most 40 characters.",
		)
		expect(await refused("a".repeat(201))).toContain("<=200 characters")
	})
})

describe("rename_player", () => {
	it("renames a player found by name", async () => {
		const { id, version } = await added("Překlep Jméno")

		expect(
			await callTool({
				token,
				name: "rename_player",
				args: { player: "preklep", newName: "Oprava", version },
			}),
		).toEqual({ id, name: "Oprava", version: 2 })
	})

	it("refuses a stale version", async () => {
		await added("Starší")

		expect(
			await refusedTool({
				token,
				name: "rename_player",
				args: { player: "Starší", newName: "Novější", version: 9 },
			}),
		).toContain(STALE_VERSION)
	})

	it("lets a member rename themself but nobody else with an account", async () => {
		const rename = { name: "rename_player", token }

		expect(
			await refusedTool({
				...rename,
				args: { player: "Admin", newName: "Šéf", version: 1 },
			}),
		).toBe(PLAYER_ONLY)
		expect(
			await callTool({
				...rename,
				args: { player: petr.playerId, newName: "Péťa", version: 1 },
			}),
		).toEqual({ id: petr.playerId, name: "Péťa", version: 2 })
		await callTool({
			...rename,
			args: { player: petr.playerId, newName: "Petr", version: 2 },
		})
	})
})

describe("merge_players", () => {
	it("moves the duplicate's matches to the kept player, and undo brings it back", async () => {
		const duplicate = await added("Honza Dvojník")
		const keep = await added("Jan Pravý")
		const rival = await added("Soupeř")
		const matchId = await recordWin(duplicate.id, rival.id)

		const merged = await callTool<{ changeId: string }>({
			token,
			name: "merge_players",
			args: { duplicate: "Honza Dvojník", keep: "Jan Pravý" },
		})

		expect(merged).toEqual({
			removed: { id: duplicate.id, name: "Honza Dvojník" },
			kept: { id: keep.id, name: "Jan Pravý" },
			changeId: expect.any(String),
		})
		expect(await listed("Honza Dvojník")).toBeUndefined()
		expect(await bluePlayerOf(matchId)).toBe(keep.id)

		expect((await undo(merged.changeId)).status).toBe(200)
		expect((await listed("Honza Dvojník"))?.id).toBe(duplicate.id)
		expect(await bluePlayerOf(matchId)).toBe(duplicate.id)
	})

	it("refuses a duplicate with an account, even for an admin", async () => {
		await added("Petr Host")

		expect(
			await refusedTool({
				token: adminToken,
				name: "merge_players",
				args: { duplicate: petr.playerId, keep: "Petr Host" },
			}),
		).toBe("A player with an account can't be merged into another one.")
	})

	it("refuses a member merging into somebody else's account", async () => {
		await added("Admin Host")

		expect(
			await refusedTool({
				token,
				name: "merge_players",
				args: { duplicate: "Admin Host", keep: "Admin" },
			}),
		).toBe(PLAYER_ONLY)
	})

	it("refuses two names of one player", async () => {
		const { id } = await added("Jediný")

		expect(
			await refusedTool({
				token,
				name: "merge_players",
				args: { duplicate: "Jediný", keep: id },
			}),
		).toBe("A player can't be merged into themselves.")
	})
})

describe("delete_player", () => {
	it("takes the player off the list, and undo brings them back", async () => {
		const { id } = await added("Omylem")

		const deleted = await callTool<{ changeId: string }>({
			token,
			name: "delete_player",
			args: { player: "Omylem" },
		})

		expect(deleted).toEqual({
			deleted: { id, name: "Omylem" },
			changeId: expect.any(String),
		})
		expect(await listed("Omylem")).toBeUndefined()
		expect((await undo(deleted.changeId)).status).toBe(200)
		expect((await listed("Omylem"))?.id).toBe(id)
	})

	it("refuses a player with an account", async () => {
		const refused = (agent: string) =>
			refusedTool({
				token: agent,
				name: "delete_player",
				args: { player: "Admin" },
			})

		expect(await refused(token)).toBe(PLAYER_ONLY)
		expect(await refused(adminToken)).toBe(
			"A player with an account can't be deleted.",
		)
	})
})
