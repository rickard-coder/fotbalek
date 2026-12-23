import { beforeAll, describe, expect, it } from "vitest"
import {
	callTool,
	connectAgent,
	mcpResult,
	refusedTool,
} from "../../__support__/test-agent"
import {
	applyTestMigrations,
	signInAdmin,
	signInMember,
} from "../../__support__/test-app"

type ListedTool = {
	name: string
	title: string
	description: string
	inputSchema: {
		type: string
		additionalProperties?: boolean
		properties?: Record<string, unknown>
	}
	annotations: { readOnlyHint: boolean; destructiveHint: boolean }
}
type Side = { entrantId: string }
type Tournament = {
	tournament: { id: string; finished: boolean }
	entrants: { id: string; players: { name: string }[] }[]
	schedule: { upcoming: { blue: Side; orange: Side }[] }
	standings: { label: string; points: number }[]
}

let token: string

beforeAll(async () => {
	await applyTestMigrations()
	const admin = await signInAdmin()
	const member = await signInMember({ adminCookie: admin.cookie, name: "Petr" })
	token = await connectAgent({ cookie: member.cookie })
})

describe("the tools an agent is offered", () => {
	it("each have their own name, a title and a closed list of arguments", async () => {
		const { tools } = await mcpResult<{ tools: ListedTool[] }>({
			token,
			method: "tools/list",
		})

		expect(new Set(tools.map(({ name }) => name)).size).toBe(tools.length)
		for (const tool of tools) {
			expect(tool.name).toMatch(/^[a-z]+(_[a-z]+)*$/)
			expect(tool.title).not.toBe("")
			expect(tool.inputSchema).toMatchObject({
				type: "object",
				additionalProperties: false,
			})
		}
	})

	it("mark what deletes or revokes, so clients ask first", async () => {
		const { tools } = await mcpResult<{ tools: ListedTool[] }>({
			token,
			method: "tools/list",
		})
		const destructive = tools
			.filter(({ annotations }) => annotations.destructiveHint)
			.map(({ name }) => name)

		expect(destructive.toSorted()).toEqual([
			"cancel_live_match",
			"create_invite",
			"create_recovery_invite",
			"delete_match",
			"delete_passkey",
			"delete_player",
			"delete_tournament",
			"disconnect_agent",
			"merge_players",
			"remove_access",
			"remove_entrant",
			"revoke_invite",
			"sign_out_devices",
		])
	})

	it("refuse an id that would lead to another API route", async () => {
		const { tools } = await mcpResult<{ tools: ListedTool[] }>({
			token,
			method: "tools/list",
		})
		const takingIds = tools.flatMap(({ name, inputSchema }) =>
			Object.keys(inputSchema.properties ?? {})
				.filter((key) => key.endsWith("Id"))
				.map((key) => ({ name, key })),
		)

		expect(takingIds.length).toBeGreaterThan(20)
		for (const { name, key } of takingIds) {
			await expect(
				callTool({ token, name, args: { [key]: "../me/passkeys?" } }),
			).rejects.toThrow(/Not an id/)
		}
	})

	it("refuse an argument they don't have", async () => {
		await expect(
			callTool({ token, name: "list_players", args: { search: "Petr" } }),
		).rejects.toThrow(/search/)
	})
})

it("plays a tournament from what get_tournament says", async () => {
	const created = await callTool<Tournament>({
		token,
		name: "create_tournament",
		args: {
			name: "Vánoční",
			format: "round_robin",
			mode: "1v1",
			entrants: [["Petr"], ["Admin"]],
		},
	})
	const args = { tournamentId: created.tournament.id }
	const { entrants, schedule } = await callTool<Tournament>({
		token,
		name: "get_tournament",
		args,
	})
	const [pairing] = schedule.upcoming
	const playersOf = ({ entrantId }: Side) =>
		entrants.find(({ id }) => id === entrantId)!.players.map(({ name }) => name)
	const result = {
		...args,
		blue: playersOf(pairing!.blue),
		orange: playersOf(pairing!.orange),
		scoreBlue: 10,
		scoreOrange: 7,
	}
	await callTool({ token, name: "record_match", args: result })
	const played = await callTool<Tournament>({
		token,
		name: "get_tournament",
		args,
	})

	expect(played.tournament.finished).toBe(true)
	expect(played.schedule.upcoming).toEqual([])
	// The pairing is spent, so logging it twice by mistake is refused.
	expect(await refusedTool({ token, name: "record_match", args: result })).toBe(
		"These opponents have no match to play in this tournament.",
	)
})
