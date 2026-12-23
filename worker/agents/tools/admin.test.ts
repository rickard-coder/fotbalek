import { beforeAll, describe, expect, it } from "vitest"
import {
	callTool,
	connectAgent,
	mcpRequest,
	refusedTool,
} from "../../__support__/test-agent"
import {
	applyTestMigrations,
	inviteTokenOf,
	redeem,
	signInAdmin,
	signInMember,
} from "../../__support__/test-app"
import { AGENT_OWN_RECOVERY } from "../../routes/admin"

type Account = {
	id: string
	name: string
	role: string
	accessRemovedAt: string | null
	passkeyCount: number
}

const ADMIN_ONLY = "Only the admin can do this."

let admin: Awaited<ReturnType<typeof signInAdmin>>
let member: Awaited<ReturnType<typeof signInMember>>
let adminToken: string
let memberToken: string

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	member = await signInMember({ adminCookie: admin.cookie, name: "Petr" })
	adminToken = await connectAgent({ cookie: admin.cookie })
	memberToken = await connectAgent({ cookie: member.cookie })
})

describe("a member's agent", () => {
	it.each(["list_accounts", "create_recovery_invite", "remove_access"])(
		"is refused %s",
		async (name) => {
			const args = name === "list_accounts" ? {} : { accountId: admin.userId }

			expect(await refusedTool({ token: memberToken, name, args })).toBe(
				ADMIN_ONLY,
			)
		},
	)
})

describe("the admin's agent", () => {
	it("lists accounts", async () => {
		expect(
			await callTool<Account[]>({ token: adminToken, name: "list_accounts" }),
		).toMatchObject([
			{ id: admin.userId, name: "Admin", role: "admin", passkeyCount: 0 },
			{ id: member.userId, name: "Petr", accessRemovedAt: null },
		])
	})

	it("refuses a player id in place of an account id", async () => {
		expect(
			await refusedTool({
				token: adminToken,
				name: "create_recovery_invite",
				args: { accountId: member.playerId },
			}),
		).toBe("This account doesn't exist.")
	})

	it("can't make itself a way in that would outlive it", async () => {
		expect(
			await refusedTool({
				token: adminToken,
				name: "create_recovery_invite",
				args: { accountId: admin.userId },
			}),
		).toBe(AGENT_OWN_RECOVERY)
	})

	it("can't remove its own user's access", async () => {
		expect(
			await refusedTool({
				token: adminToken,
				name: "remove_access",
				args: { accountId: admin.userId },
			}),
		).toBe("You can't remove your own access.")
	})

	it("removes access and gives it back with a recovery link", async () => {
		const args = { accountId: member.userId }
		const removed = await callTool<Account>({
			token: adminToken,
			name: "remove_access",
			args,
		})

		expect(removed).toMatchObject({
			id: member.userId,
			name: "Petr",
			accessRemovedAt: expect.stringMatching(/Z$/),
		})
		expect(
			(await mcpRequest({ token: memberToken, method: "tools/list" })).status,
		).toBe(401)

		const { url } = await callTool<{ url: string }>({
			token: adminToken,
			name: "create_recovery_invite",
			args,
		})
		const recovered = await redeem({ token: inviteTokenOf(url) })
		expect(await recovered.json()).toMatchObject({
			user: { id: member.userId },
		})
	})
})
