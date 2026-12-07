import { describe, expect, it } from "vitest"
import {
	mayCancelLive,
	mayChangeMatch,
	mayEditPlayer,
	mayRunTournament,
} from "./permissions"

const eva = { id: "u-eva", playerId: "p-eva", role: "member" as const }
const seat = (id: string) => ({ id, name: id })
const match = {
	createdBy: "u-admin",
	playedAt: Date.now(),
	blue: [seat("p-eva")],
	orange: [seat("p-guest")],
}

describe("permissions in the app", () => {
	it("allows nothing without a sign-in", () => {
		expect(mayChangeMatch({ viewer: null, match })).toBe(false)
		expect(mayCancelLive({ viewer: undefined, match })).toBe(false)
		expect(
			mayEditPlayer({ viewer: null, player: { id: "p-x", hasAccount: false } }),
		).toBe(false)
		expect(
			mayRunTournament({ viewer: null, tournament: { createdBy: "u-eva" } }),
		).toBe(false)
	})

	it("reads the players of a match from both sides", () => {
		expect(mayChangeMatch({ viewer: eva, match })).toBe(true)
		expect(
			mayChangeMatch({
				viewer: eva,
				match: { ...match, blue: [seat("p-ivan")] },
			}),
		).toBe(false)
		expect(
			mayCancelLive({
				viewer: eva,
				match: { ...match, blue: [seat("p-ivan")], orange: [seat("p-eva")] },
			}),
		).toBe(true)
	})

	it("follows the shared rules for players and tournaments", () => {
		expect(
			mayEditPlayer({
				viewer: eva,
				player: { id: "p-ivan", hasAccount: true },
			}),
		).toBe(false)
		expect(
			mayRunTournament({ viewer: eva, tournament: { createdBy: "u-eva" } }),
		).toBe(true)
	})
})
