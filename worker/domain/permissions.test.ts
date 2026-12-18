import { describe, expect, it } from "vitest"
import {
	canCancelLive,
	canChangeMatch,
	canEditPlayer,
	canRunTournament,
	LIVE_ONLY,
	LOCK_MS,
	MATCH_LOCKED,
	MATCH_ONLY,
	PLAYER_ONLY,
	TOURNAMENT_ONLY,
} from "./permissions"

const NOW = Date.UTC(2026, 11, 7, 12)
const admin = { id: "u-admin", playerId: "p-admin", role: "admin" as const }
const eva = { id: "u-eva", playerId: "p-eva", role: "member" as const }
const ivan = { id: "u-ivan", playerId: "p-ivan", role: "member" as const }
const ok = { ok: true }

describe("canEditPlayer", () => {
	it("lets anyone edit a guest", () => {
		expect(
			canEditPlayer({
				viewer: eva,
				player: { id: "p-guest", hasAccount: false },
			}),
		).toEqual(ok)
	})

	it("lets only the player and the admin edit a player with an account", () => {
		const player = { id: "p-ivan", hasAccount: true }
		expect(canEditPlayer({ viewer: ivan, player })).toEqual(ok)
		expect(canEditPlayer({ viewer: admin, player })).toEqual(ok)
		expect(canEditPlayer({ viewer: eva, player })).toEqual({
			ok: false,
			message: PLAYER_ONLY,
		})
	})
})

describe("canChangeMatch", () => {
	const match = {
		createdBy: "u-admin",
		playedAt: NOW - 60_000,
		createdAt: NOW - 60_000,
		playerIds: ["p-eva", "p-guest"],
	}

	it("lets a player of the match, its recorder and the admin change it", () => {
		expect(canChangeMatch({ viewer: eva, match, now: NOW })).toEqual(ok)
		expect(
			canChangeMatch({
				viewer: ivan,
				match: { ...match, createdBy: "u-ivan" },
				now: NOW,
			}),
		).toEqual(ok)
		expect(canChangeMatch({ viewer: admin, match, now: NOW })).toEqual(ok)
	})

	it("refuses someone who neither played nor recorded it", () => {
		expect(canChangeMatch({ viewer: ivan, match, now: NOW })).toEqual({
			ok: false,
			message: MATCH_ONLY,
		})
	})

	it("locks a match played and logged more than 7 days ago for everyone but the admin", () => {
		const old = {
			...match,
			playedAt: NOW - LOCK_MS - 1,
			createdAt: NOW - LOCK_MS - 1,
		}
		expect(LOCK_MS).toBe(7 * 24 * 60 * 60 * 1000)
		expect(canChangeMatch({ viewer: eva, match: old, now: NOW })).toEqual({
			ok: false,
			message: MATCH_LOCKED,
		})
		expect(canChangeMatch({ viewer: admin, match: old, now: NOW })).toEqual(ok)
		expect(
			canChangeMatch({
				viewer: eva,
				match: { ...match, playedAt: NOW - LOCK_MS, createdAt: NOW - LOCK_MS },
				now: NOW,
			}),
		).toEqual(ok)
	})

	it("keeps a match dated back open for 7 days from when it was logged", () => {
		const backdated = {
			...match,
			playedAt: NOW - LOCK_MS - 60_000,
			createdAt: NOW - LOCK_MS + 60_000,
		}

		expect(canChangeMatch({ viewer: eva, match: backdated, now: NOW })).toEqual(
			ok,
		)
		expect(
			canChangeMatch({
				viewer: eva,
				match: backdated,
				now: NOW + 2 * 60_000,
			}),
		).toEqual({ ok: false, message: MATCH_LOCKED })
	})

	it("refuses a viewer without a player only by the recorder rule", () => {
		const noPlayer = { id: "u-x", playerId: null, role: "member" as const }
		expect(canChangeMatch({ viewer: noPlayer, match, now: NOW })).toEqual({
			ok: false,
			message: MATCH_ONLY,
		})
	})
})

describe("canCancelLive", () => {
	const live = { createdBy: "u-admin", playerIds: ["p-eva", "p-guest"] }

	it("lets its players, whoever started it and the admin cancel it", () => {
		expect(canCancelLive({ viewer: eva, match: live })).toEqual(ok)
		expect(
			canCancelLive({ viewer: ivan, match: { ...live, createdBy: "u-ivan" } }),
		).toEqual(ok)
		expect(canCancelLive({ viewer: admin, match: live })).toEqual(ok)
	})

	it("refuses anyone else", () => {
		expect(canCancelLive({ viewer: ivan, match: live })).toEqual({
			ok: false,
			message: LIVE_ONLY,
		})
	})
})

describe("canRunTournament", () => {
	it("lets only the organizer and the admin change a tournament", () => {
		const tournament = { createdBy: "u-eva" }
		expect(canRunTournament({ viewer: eva, tournament })).toEqual(ok)
		expect(canRunTournament({ viewer: admin, tournament })).toEqual(ok)
		expect(canRunTournament({ viewer: ivan, tournament })).toEqual({
			ok: false,
			message: TOURNAMENT_ONLY,
		})
	})
})
