import { describe, expect, it } from "vitest"
import { LOCK_MS } from "../../worker/domain/permissions"
import {
	mayCancelLive,
	mayChangeMatch,
	mayEditPlayer,
	mayRunTournament,
} from "./permissions"

const eva = { id: "u-eva", playerId: "p-eva", role: "member" as const }
const seat = (id: string) => ({ id, name: id })
const match = {
	mine: false,
	playedAt: Date.now(),
	createdAt: Date.now(),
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
		expect(mayRunTournament({ viewer: null, tournament: { mine: true } })).toBe(
			false,
		)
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
		expect(mayRunTournament({ viewer: eva, tournament: { mine: true } })).toBe(
			true,
		)
	})
})

describe("the 7-day lock", () => {
	it("counts from when a match was logged when it was dated back", () => {
		const backdated = {
			...match,
			playedAt: Date.now() - LOCK_MS - 60_000,
			createdAt: Date.now() - 60_000,
		}

		expect(mayChangeMatch({ viewer: eva, match: backdated })).toBe(true)
		expect(
			mayChangeMatch({
				viewer: eva,
				match: { ...backdated, createdAt: backdated.playedAt },
			}),
		).toBe(false)
	})
})

describe("what the viewer created", () => {
	const theirs = { ...match, mine: true, blue: [seat("p-ivan")] }

	it("lets the creator change and cancel a match they do not play in", () => {
		expect(mayChangeMatch({ viewer: eva, match: theirs })).toBe(true)
		expect(mayCancelLive({ viewer: eva, match: theirs })).toBe(true)
		expect(
			mayChangeMatch({ viewer: eva, match: { ...theirs, mine: false } }),
		).toBe(false)
	})

	it("lets only the creator or the admin run a tournament", () => {
		const admin = { id: "u-admin", playerId: null, role: "admin" as const }
		expect(mayRunTournament({ viewer: eva, tournament: { mine: false } })).toBe(
			false,
		)
		expect(
			mayRunTournament({ viewer: admin, tournament: { mine: false } }),
		).toBe(true)
	})
})
