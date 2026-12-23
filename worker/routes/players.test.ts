import { env } from "cloudflare:workers"
import { and, desc, eq } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
	signInMember,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import {
	change,
	entrant,
	match,
	matchPlayer,
	player,
	tournament,
} from "../db/schema"
import { STALE_VERSION } from "../history/refuse-conflict"

type PlayerBody = {
	id: string
	name: string
	version: number
	hasAccount: boolean
}

type InsertMatchParams = {
	blue: string[]
	orange: string[]
	status?: "live" | "paused" | "finished"
	deletedAt?: number | null
	playedAt?: number
}

const IN_PLAY = "This player is in an unfinished match or tournament."

const db = getDb(env)
let admin: { cookie: string; userId: string }

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
})

const createPlayer = async (name: string) => {
	const response = await apiRequest({
		path: "/api/players",
		method: "POST",
		cookie: admin.cookie,
		body: { name },
	})
	if (response.status !== 201) throw new Error(await response.text())
	return response.json<PlayerBody>()
}

const insertMatch = async ({
	blue,
	orange,
	status = "finished",
	deletedAt = null,
	playedAt = Date.now(),
}: InsertMatchParams) => {
	const id = crypto.randomUUID()
	const now = Date.now()
	await db.batch([
		db.insert(match).values({
			id,
			mode: blue.length === 2 ? "2v2" : "1v1",
			status,
			scoreBlue: status === "finished" ? 10 : 3,
			scoreOrange: 4,
			playedAt,
			createdBy: admin.userId,
			updatedAt: now,
			deletedAt,
		}),
		db.insert(matchPlayer).values([
			...blue.map((playerId, position) => ({
				matchId: id,
				side: "blue" as const,
				position: position as 0 | 1,
				playerId,
			})),
			...orange.map((playerId, position) => ({
				matchId: id,
				side: "orange" as const,
				position: position as 0 | 1,
				playerId,
			})),
		]),
	])
	return id
}

const playerRow = (id: string) =>
	db.select().from(player).where(eq(player.id, id)).get()

const changesOf = (entityId: string) =>
	db
		.select()
		.from(change)
		.where(and(eq(change.entity, "player"), eq(change.entityId, entityId)))
		.orderBy(change.at)

const listPlayers = async () => {
	const response = await apiRequest({ path: "/api/players" })
	return response.json<PlayerBody[]>()
}

const deletePlayer = (id: string) =>
	apiRequest({
		path: `/api/players/${id}`,
		method: "DELETE",
		cookie: admin.cookie,
	})

const sent = async (path: string, body: unknown) => {
	const response = await apiRequest({
		path,
		method: "POST",
		cookie: admin.cookie,
		body,
	})
	if (!response.ok) throw new Error(await response.text())
	return response.json<{ id: string }>()
}

const knockout = async (name: string, playerIds: string[]) =>
	(
		await sent("/api/tournaments", {
			name,
			format: "knockout",
			mode: "1v1",
			entrants: playerIds.map((id) => ({ players: [id] })),
		})
	).id

const won = (tournamentId: string, winner: string, loser: string) =>
	sent("/api/matches", {
		mode: "1v1",
		blue: [winner],
		orange: [loser],
		scoreBlue: 10,
		scoreOrange: 4,
		tournamentId,
	})

const entrantsOf = (tournamentId: string) =>
	db
		.select({ playerAId: entrant.playerAId })
		.from(entrant)
		.where(eq(entrant.tournamentId, tournamentId))
		.orderBy(entrant.seed)

const mergePlayers = (id: string, intoId: string) =>
	apiRequest({
		path: `/api/players/${id}/merge`,
		method: "POST",
		cookie: admin.cookie,
		body: { intoId },
	})

describe("name length", () => {
	const named = (name: string) =>
		apiRequest({
			path: "/api/players",
			method: "POST",
			cookie: admin.cookie,
			body: { name },
		})

	it("takes 40 characters after cleaning and refuses 41", async () => {
		const fits = await named(`  ${"Š".repeat(40)}  `)
		const tooLong = await named("Ž".repeat(41))

		expect(fits.status).toBe(201)
		expect(tooLong.status).toBe(400)
		expect(await tooLong.json()).toEqual({
			message: "A name can have at most 40 characters.",
		})
	})

	it("refuses renaming to more than 40 characters", async () => {
		const short = await createPlayer("Krátký")

		const response = await apiRequest({
			path: `/api/players/${short.id}`,
			method: "PATCH",
			cookie: admin.cookie,
			body: { name: "D".repeat(41), version: 1 },
		})

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({
			message: "A name can have at most 40 characters.",
		})
	})
})

describe("create", () => {
	it("needs a signed-in user", async () => {
		const response = await apiRequest({
			path: "/api/players",
			method: "POST",
			body: { name: "Tereza" },
		})

		expect(response.status).toBe(401)
		expect(await response.json()).toEqual({
			message: "Sign in to do this.",
		})
	})

	it("stores the cleaned name and logs it", async () => {
		const created = await createPlayer("  Tereza   Nová ")

		expect(created).toMatchObject({ name: "Tereza Nová", version: 1 })
		const [logged] = await changesOf(created.id)
		expect(logged).toMatchObject({
			action: "create",
			summary: "Added player Tereza Nová",
			actorUserId: admin.userId,
			actorName: "Admin",
			before: null,
			after: { entity: "player", version: 1 },
		})
	})

	it("refuses a name that differs only in case and spaces", async () => {
		await createPlayer(" Kuba ")

		const response = await apiRequest({
			path: "/api/players",
			method: "POST",
			cookie: admin.cookie,
			body: { name: "kuba" },
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "The name Kuba is taken.",
		})
	})

	it("refuses an empty name", async () => {
		const response = await apiRequest({
			path: "/api/players",
			method: "POST",
			cookie: admin.cookie,
			body: { name: "   " },
		})

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({ message: "Enter a name." })
	})
})

describe("list", () => {
	it("lists visible players in Czech order with their account flag", async () => {
		await createPlayer("Čeněk")
		await createPlayer("Cyril")
		await createPlayer("David")
		const hidden = await createPlayer("Ctibor")
		await db
			.update(player)
			.set({ hiddenAt: Date.now() })
			.where(eq(player.id, hidden.id))

		const players = await listPlayers()
		const names = players.map((listed) => listed.name)

		expect(names.indexOf("Cyril")).toBeLessThan(names.indexOf("Čeněk"))
		expect(names.indexOf("Čeněk")).toBeLessThan(names.indexOf("David"))
		expect(names).not.toContain("Ctibor")
		expect(players.find((listed) => listed.name === "Admin")).toMatchObject({
			hasAccount: true,
		})
		expect(players.find((listed) => listed.name === "Cyril")).toMatchObject({
			hasAccount: false,
			version: 1,
		})
	})

	it("puts who played most in the last 30 days first, then the rest in Czech order", async () => {
		const [often, twice, once, old, older, gone, goner] = await Promise.all(
			[
				"Žofie",
				"Zbyněk",
				"Zuzana",
				"Alois",
				"Bedřich",
				"Cecílie",
				"Dalibor",
			].map(createPlayer),
		)
		const day = 24 * 60 * 60 * 1000
		for (const opponent of [twice, twice, once]) {
			await insertMatch({ blue: [often!.id], orange: [opponent!.id] })
		}
		for (let game = 0; game < 4; game++) {
			await insertMatch({
				blue: [old!.id],
				orange: [older!.id],
				playedAt: Date.now() - 31 * day,
			})
			await insertMatch({
				blue: [gone!.id],
				orange: [goner!.id],
				deletedAt: Date.now(),
			})
		}

		const names = (await listPlayers()).map((listed) => listed.name)

		expect(names.slice(0, 3)).toEqual(["Žofie", "Zbyněk", "Zuzana"])
		const rest = names.slice(3)
		expect(rest).toEqual(rest.toSorted((a, b) => a.localeCompare(b, "cs")))
		expect(rest).toEqual(
			expect.arrayContaining(["Alois", "Bedřich", "Cecílie", "Dalibor"]),
		)
	})
})

describe("rename", () => {
	it("renames, bumps the version and logs both snapshots", async () => {
		const tereza = await createPlayer("Terka")

		const response = await apiRequest({
			path: `/api/players/${tereza.id}`,
			method: "PATCH",
			cookie: admin.cookie,
			body: { name: "Tereza", version: 1 },
		})

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			name: "Tereza",
			version: 2,
		})
		const [, renamed] = await changesOf(tereza.id)
		expect(renamed).toMatchObject({
			action: "update",
			summary: "Renamed player Terka to Tereza",
			before: { entity: "player", version: 1 },
			after: { entity: "player", version: 2 },
		})
	})

	it("refuses a stale version and writes nothing", async () => {
		const ondra = await createPlayer("Ondra")
		const rename = (name: string) =>
			apiRequest({
				path: `/api/players/${ondra.id}`,
				method: "PATCH",
				cookie: admin.cookie,
				body: { name, version: 1 },
			})
		await rename("Ondřej")

		const response = await rename("Ondráš")

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: STALE_VERSION,
		})
		expect(await playerRow(ondra.id)).toMatchObject({
			name: "Ondřej",
			version: 2,
		})
		expect(await changesOf(ondra.id)).toHaveLength(2)
	})

	it("lets exactly one of two renames from the same version win", async () => {
		const adam = await createPlayer("Adam")
		const rename = (name: string) =>
			apiRequest({
				path: `/api/players/${adam.id}`,
				method: "PATCH",
				cookie: admin.cookie,
				body: { name, version: 1 },
			})

		const responses = await Promise.all([rename("Adámek"), rename("Áda")])

		expect(responses.map((response) => response.status).sort()).toEqual([
			200, 409,
		])
		expect(await playerRow(adam.id)).toMatchObject({ version: 2 })
		expect(await changesOf(adam.id)).toHaveLength(2)
	})

	it("refuses renaming to another player's name", async () => {
		await createPlayer("Matěj")
		const other = await createPlayer("Mates")

		const response = await apiRequest({
			path: `/api/players/${other.id}`,
			method: "PATCH",
			cookie: admin.cookie,
			body: { name: " matěj ", version: 1 },
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "The name Matěj is taken.",
		})
	})

	it("allows changing only the case of a name", async () => {
		const filip = await createPlayer("filip")

		const response = await apiRequest({
			path: `/api/players/${filip.id}`,
			method: "PATCH",
			cookie: admin.cookie,
			body: { name: "Filip", version: 1 },
		})

		expect(response.status).toBe(200)
		expect(await playerRow(filip.id)).toMatchObject({ name: "Filip" })
	})
})

describe("merge", () => {
	it("moves every match of the source onto the target and hides the source", async () => {
		const source = await createPlayer("Kubík")
		const target = await createPlayer("Jakub")
		const rival = await createPlayer("Soupeř")
		const first = await insertMatch({ blue: [source.id], orange: [rival.id] })
		const second = await insertMatch({ blue: [rival.id], orange: [source.id] })

		const response = await mergePlayers(source.id, target.id)

		expect(response.status).toBe(200)
		const { changeId } = await response.json<{ changeId: string }>()
		const rows = await db
			.select()
			.from(matchPlayer)
			.where(eq(matchPlayer.playerId, target.id))
		expect(rows.map((row) => row.matchId).sort()).toEqual(
			[first, second].sort(),
		)
		expect(
			await db
				.select()
				.from(matchPlayer)
				.where(eq(matchPlayer.playerId, source.id)),
		).toEqual([])
		expect(await playerRow(source.id)).toMatchObject({
			hiddenAt: expect.any(Number),
			deletedAt: null,
			version: 2,
		})
		const logged = await db
			.select()
			.from(change)
			.where(eq(change.id, changeId))
			.get()
		expect(logged).toMatchObject({
			entity: "player",
			entityId: source.id,
			action: "merge",
			summary: "Merged player Kubík into Jakub",
			before: { entity: "player", version: 1 },
			after: { entity: "player", version: 2 },
		})
		const moved = (logged!.before as { rows: { matchPlayer: unknown[] } }).rows
			.matchPlayer
		expect(moved).toHaveLength(2)
		expect(moved).toEqual(
			expect.arrayContaining([
				{
					matchId: first,
					side: "blue",
					position: 0,
					playerId: source.id,
					role: null,
				},
				{
					matchId: second,
					side: "orange",
					position: 0,
					playerId: source.id,
					role: null,
				},
			]),
		)
	})

	it("moves the source's tournament entries onto the target", async () => {
		const source = await createPlayer("Kubíček")
		const target = await createPlayer("Jakoubek")
		const rival = await createPlayer("Sokol")
		const cup = await knockout("Sloučený pohár", [source.id, rival.id])
		await won(cup, source.id, rival.id)

		const response = await mergePlayers(source.id, target.id)

		expect(response.status).toBe(200)
		expect(await entrantsOf(cup)).toEqual([
			{ playerAId: target.id },
			{ playerAId: rival.id },
		])
		expect(
			await db.select().from(tournament).where(eq(tournament.id, cup)).get(),
		).toMatchObject({ version: 2 })
		const detail = await (
			await apiRequest({ path: `/api/tournaments/${cup}` })
		).json<{ entrants: { label: string }[] }>()
		expect(detail.entrants.map(({ label }) => label)).toEqual([
			"Jakoubek",
			"Sokol",
		])
	})

	it("refuses two players entered in the same tournament", async () => {
		const [source, target, first, second] = await Promise.all(
			["Vyřazený", "Poražený", "Postupující", "Vítězící"].map(createPlayer),
		)
		const cup = await knockout("Společný pohár", [
			source!.id,
			target!.id,
			second!.id,
			first!.id,
		])
		await won(cup, first!.id, source!.id)
		await won(cup, second!.id, target!.id)
		await won(cup, second!.id, first!.id)

		const response = await mergePlayers(source!.id, target!.id)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message:
				"These players were in the same tournament, so they can't be merged.",
		})
	})

	it("refuses merging a player into themself", async () => {
		const self = await createPlayer("Sám")

		const response = await mergePlayers(self.id, self.id)

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({
			message: "A player can't be merged into themselves.",
		})
	})

	it("refuses two players who played in the same match", async () => {
		const blue = await createPlayer("Modrý")
		const orange = await createPlayer("Oranžový")
		await insertMatch({ blue: [blue.id], orange: [orange.id] })

		const response = await mergePlayers(blue.id, orange.id)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "These players were in the same match, so they can't be merged.",
		})
	})

	it("refuses a source who has an account", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Členka",
		})
		const guest = await createPlayer("Host")

		const response = await mergePlayers(member.playerId, guest.id)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "A player with an account can't be merged into another one.",
		})
	})

	it("refuses a source in a live match", async () => {
		const source = await createPlayer("Hraje Teď")
		const target = await createPlayer("Cíl")
		const rival = await createPlayer("Protihráč")
		await insertMatch({ blue: [source.id], orange: [rival.id], status: "live" })

		const response = await mergePlayers(source.id, target.id)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: IN_PLAY })
	})
})

describe("delete", () => {
	it("soft-deletes a player with no matches", async () => {
		const nobody = await createPlayer("Nikdo")

		const response = await deletePlayer(nobody.id)

		expect(response.status).toBe(200)
		const { changeId } = await response.json<{ changeId: string }>()
		expect(await playerRow(nobody.id)).toMatchObject({
			deletedAt: expect.any(Number),
			hiddenAt: null,
			version: 2,
		})
		expect(
			await db.select().from(change).where(eq(change.id, changeId)).get(),
		).toMatchObject({
			action: "delete",
			summary: "Deleted player Nikdo",
			before: { entity: "player", version: 1 },
			after: { entity: "player", version: 2 },
		})
		expect((await listPlayers()).map((listed) => listed.id)).not.toContain(
			nobody.id,
		)
	})

	it("soft-deletes a player whose only match was deleted", async () => {
		const once = await createPlayer("Jednou")
		const rival = await createPlayer("Jindy")
		await insertMatch({
			blue: [once.id],
			orange: [rival.id],
			deletedAt: Date.now(),
		})

		await deletePlayer(once.id)

		expect(await playerRow(once.id)).toMatchObject({
			deletedAt: expect.any(Number),
			hiddenAt: null,
		})
	})

	it("only hides a player who has played, and keeps them in the match", async () => {
		const veteran = await createPlayer("Veterán")
		const rival = await createPlayer("Nováček")
		const played = await insertMatch({
			blue: [veteran.id],
			orange: [rival.id],
		})

		const response = await deletePlayer(veteran.id)

		expect(response.status).toBe(200)
		expect(await playerRow(veteran.id)).toMatchObject({
			hiddenAt: expect.any(Number),
			deletedAt: null,
			version: 2,
		})
		expect(
			await db
				.select({ playerId: matchPlayer.playerId })
				.from(matchPlayer)
				.where(eq(matchPlayer.matchId, played)),
		).toContainEqual({ playerId: veteran.id })
		const [, hidden] = await changesOf(veteran.id)
		expect(hidden).toMatchObject({
			action: "hide",
			summary: "Deleted player Veterán",
		})
		expect((await listPlayers()).map((listed) => listed.id)).not.toContain(
			veteran.id,
		)
	})

	it.each(["live", "paused"] as const)(
		"refuses a player in a %s match",
		async (status) => {
			const busy = await createPlayer(`Zaneprázdněný ${status}`)
			const rival = await createPlayer(`Soupeř ${status}`)
			await insertMatch({ blue: [busy.id], orange: [rival.id], status })

			const response = await deletePlayer(busy.id)

			expect(response.status).toBe(409)
			expect(await response.json()).toEqual({ message: IN_PLAY })
			expect(await playerRow(busy.id)).toMatchObject({
				hiddenAt: null,
				deletedAt: null,
				version: 1,
			})
		},
	)

	it("refuses a player who is an entrant of a tournament", async () => {
		const entered = await createPlayer("Turnajový")
		const [cup] = await db
			.insert(tournament)
			.values({
				name: "Pohár",
				format: "round_robin",
				mode: "1v1",
				createdBy: admin.userId,
			})
			.returning()
		await db
			.insert(entrant)
			.values({ tournamentId: cup!.id, playerAId: entered.id, seed: 1 })

		const response = await deletePlayer(entered.id)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: IN_PLAY })
	})

	it("allows a player whose tournament was deleted", async () => {
		const former = await createPlayer("Bývalý")
		const [cup] = await db
			.insert(tournament)
			.values({
				name: "Zrušený pohár",
				format: "round_robin",
				mode: "1v1",
				createdBy: admin.userId,
				deletedAt: Date.now(),
			})
			.returning()
		await db
			.insert(entrant)
			.values({ tournamentId: cup!.id, playerAId: former.id, seed: 1 })

		const response = await deletePlayer(former.id)

		expect(response.status).toBe(200)
	})

	it("refuses a player who has an account", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Účetní",
		})

		const response = await deletePlayer(member.playerId)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "A player with an account can't be deleted.",
		})
	})

	it("answers 404 for a player already deleted", async () => {
		const gone = await createPlayer("Pryč")
		await deletePlayer(gone.id)

		const response = await deletePlayer(gone.id)

		expect(response.status).toBe(404)
		expect(await response.json()).toEqual({
			message: "This player doesn't exist.",
		})
	})
})

describe("look-alike names", () => {
	const named = (name: string) =>
		apiRequest({
			path: "/api/players",
			method: "POST",
			cookie: admin.cookie,
			body: { name },
		})

	it("refuses a name that only reads like an existing one", async () => {
		await createPlayer("Eva")

		for (const name of [
			"Eva\u{200B}",
			"Eva\u{0}",
			"\u{FF25}\u{FF56}\u{FF41}",
		]) {
			const response = await named(name)

			expect(response.status).toBe(409)
			expect(await response.json()).toEqual({
				message: "The name Eva is taken.",
			})
		}
	})

	it("refuses a look-alike of a hidden player, but not the very same name", async () => {
		const hidden = await createPlayer("Ivo")
		await db
			.update(player)
			.set({ hiddenAt: Date.now() })
			.where(eq(player.id, hidden.id))

		const lookAlike = await named("\u{FF29}\u{FF56}\u{FF4F}")
		const same = await named("Ivo")

		expect(lookAlike.status).toBe(409)
		expect(await lookAlike.json()).toEqual({
			message: "The name Ivo is taken.",
		})
		expect(same.status).toBe(201)
	})

	it("strips a right-to-left override, so the name shows as typed", async () => {
		const response = await named("\u{202E}avE")

		expect(response.status).toBe(201)
		expect(await response.json()).toMatchObject({ name: "avE" })
	})

	it("refuses renaming to a look-alike of another player", async () => {
		await createPlayer("Olga")
		const other = await createPlayer("Olina")

		const response = await apiRequest({
			path: `/api/players/${other.id}`,
			method: "PATCH",
			cookie: admin.cookie,
			body: { name: "\u{FF2F}lga", version: 1 },
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "The name Olga is taken.",
		})
	})

	it("refuses a stored name that hides an invisible character", async () => {
		const stored = await createPlayer("Hana")
		await db
			.update(player)
			.set({ name: "Hana\u{200B}", nameKey: "hana\u{200B}" })
			.where(eq(player.id, stored.id))

		const response = await named("Hana")

		expect(response.status).toBe(409)
	})

	it("keeps an emoji name byte for byte", async () => {
		const name = "Transhonza \u{1FAC3}\u{1F468}\u{200D}\u{1F37C}"

		const created = await createPlayer(name)

		expect(created.name).toBe(name)
		expect((await playerRow(created.id))?.name).toBe(name)
	})

	it("still tells names apart by their diacritics", async () => {
		// The rename tests above already turned Terka into Tereza.
		await named("Tereza")

		const accented = await named("Terezá")

		expect(accented.status).toBe(201)
		const names = (await listPlayers()).map((listed) => listed.name)
		expect(names).toEqual(expect.arrayContaining(["Tereza", "Terezá"]))
	})
})

describe("namesakes", () => {
	const latestSummary = async (entityId: string) =>
		(
			await db
				.select({ summary: change.summary })
				.from(change)
				.where(eq(change.entityId, entityId))
				.orderBy(desc(change.at), desc(change.id))
		)[0]?.summary

	const labelsOf = async (tournamentId: string) =>
		(
			await (
				await apiRequest({ path: `/api/tournaments/${tournamentId}` })
			).json<{ entrants: { label: string }[] }>()
		).entrants.map(({ label }) => label)

	it("labels tournament entrants so namesakes can be told apart", async () => {
		const [novak, martinek, iva, petr, kos, jana] = await Promise.all(
			[
				"Honza Novák",
				"Honza Martinek",
				"Iva Malá",
				"Petr Dvořák",
				"Honza Kos",
				"Jana Bílá",
			].map(createPlayer),
		)

		const singles = await knockout("Pohár jmenovců", [novak.id, martinek.id])
		const pairs = await sent("/api/tournaments", {
			name: "Dvojice jmenovců",
			format: "round_robin",
			mode: "2v2",
			entrants: [
				{ players: [novak.id, iva.id] },
				{ players: [martinek.id, petr.id] },
			],
		})
		await sent(`/api/tournaments/${pairs.id}/entrants`, {
			players: [kos.id, jana.id],
		})

		expect(await labelsOf(singles)).toEqual(["Honza Novák", "Honza Martinek"])
		expect(await labelsOf(pairs.id)).toEqual([
			"Honza N. & Iva",
			"Honza M. & Petr",
			"Honza K. & Jana",
		])
		expect(await latestSummary(pairs.id)).toBe(
			"Tournament Dvojice jmenovců: added Honza K. & Jana",
		)
	})

	it("tells namesakes apart in the history", async () => {
		const [nemec, svoboda] = await Promise.all(
			["Ota Němec", "Ota Svoboda"].map(createPlayer),
		)

		const recorded = await sent("/api/matches", {
			mode: "1v1",
			blue: [nemec.id],
			orange: [svoboda.id],
			scoreBlue: 10,
			scoreOrange: 5,
		})

		expect(await latestSummary(recorded.id)).toBe(
			"Recorded match Ota N. 10:5 Ota S.",
		)
	})

	it("lists a pair defense first in the positions it finished in", async () => {
		const [ondra, evka, rudolf] = await Promise.all(
			["Ondra Hrubý", "Evka Tichá", "Rudolf"].map(createPlayer),
		)

		const recorded = await sent("/api/matches", {
			mode: "2v1",
			blue: [ondra.id, evka.id],
			orange: [rudolf.id],
			scoreBlue: 10,
			scoreOrange: 4,
			roleSwaps: [{ side: "blue", scoreBlue: 3, scoreOrange: 2 }],
		})

		expect(await latestSummary(recorded.id)).toBe(
			"Recorded match Evka & Ondra 10:4 Rudolf",
		)
	})
})
