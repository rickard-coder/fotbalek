import { describe, expect, it } from "vitest"
import { inviteLines } from "./invite-lines"

const createdAt = Date.UTC(2026, 11, 18, 13, 30)
const expiresAt = Date.UTC(2026, 11, 25, 13, 30)

describe("inviteLines", () => {
	it("tells a member's join invites apart by when they were made", () => {
		expect(
			inviteLines({
				invite: {
					kind: "join",
					creatorName: "Eva",
					targetName: null,
					createdAt,
					expiresAt,
				},
				showCreator: false,
			}),
		).toEqual({
			title: "Invite from 18 Dec, 14:30",
			detail: "Valid until 25 Dec, 14:30",
		})
	})

	it("names the account of a recovery invite and, for the admin, who made it", () => {
		expect(
			inviteLines({
				invite: {
					kind: "recovery",
					creatorName: "Honza",
					targetName: "Lucie",
					createdAt,
					expiresAt: Date.UTC(2026, 11, 19, 13, 30),
				},
				showCreator: true,
			}),
		).toEqual({
			title: "Recovery link: Lucie",
			detail: "By Honza · valid until 19 Dec, 14:30",
		})
	})
})
