import { applyD1Migrations } from "cloudflare:test"
import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { getDb } from "./get-db"
import {
	change,
	match,
	matchPlayer,
	matchSegment,
	player,
	user,
} from "./schema"

type Entity = (typeof change.$inferSelect)["entity"]

it("keeps every match's players and segments when the match table is rebuilt", async () => {
	const db = getDb(env)
	const [before, ...after] = [
		env.TEST_MIGRATIONS.slice(0, 2),
		...env.TEST_MIGRATIONS.slice(2),
	]
	await applyD1Migrations(env.DB, before)
	await db.insert(player).values([
		{ id: "p1", name: "Adam", nameKey: "adam" },
		{ id: "p2", name: "Bára", nameKey: "bara" },
	])
	await db
		.insert(user)
		.values({ id: "u1", name: "Adam", email: "u1@fotbalek.invalid" })
	// Raw SQL: the schema already has columns these early migrations lack.
	await env.DB.batch([
		env.DB.prepare(
			"INSERT INTO match (id, mode, status, score_blue, score_orange, played_at, created_by, created_at, updated_at) VALUES ('m1', '1v1', 'finished', 10, 4, 1, 'u1', 1, 1)",
		),
		env.DB.prepare(
			"INSERT INTO match_player (match_id, side, position, player_id) VALUES ('m1', 'blue', 0, 'p1'), ('m1', 'orange', 0, 'p2')",
		),
	])
	await db
		.insert(matchSegment)
		.values({ id: "s1", matchId: "m1", startedAt: 0, endedAt: 1 })

	await applyD1Migrations(env.DB, after)

	expect(await db.select().from(match).where(eq(match.id, "m1"))).toMatchObject(
		[{ roleSwaps: [] }],
	)
	expect(
		await db.select().from(matchPlayer).where(eq(matchPlayer.matchId, "m1")),
	).toMatchObject([{ role: null }, { role: null }])
	expect(
		await db.select().from(matchSegment).where(eq(matchSegment.matchId, "m1")),
	).toHaveLength(1)
})

it("still cascades DROP TABLE with foreign keys off, which migration 0002 relies on", async () => {
	await env.DB.batch([
		env.DB.prepare("PRAGMA foreign_keys=OFF"),
		env.DB.prepare("CREATE TABLE cascade_parent (id text PRIMARY KEY)"),
		env.DB.prepare(
			"CREATE TABLE cascade_child (parent_id text REFERENCES cascade_parent(id) ON DELETE cascade)",
		),
		env.DB.prepare("INSERT INTO cascade_parent VALUES ('p')"),
		env.DB.prepare("INSERT INTO cascade_child VALUES ('p')"),
		env.DB.prepare("DROP TABLE cascade_parent"),
		env.DB.prepare("PRAGMA foreign_keys=ON"),
	])

	const left = await env.DB.prepare(
		"SELECT count(*) AS rows FROM cascade_child",
	).first<{ rows: number }>()

	expect(left).toEqual({ rows: 0 })
})

describe("history lines stored in Czech", () => {
	const run = async (rows: [Entity, string][]) => {
		const db = getDb(env)
		await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
		const actorUserId = crypto.randomUUID()
		await db.insert(user).values({
			id: actorUserId,
			name: "Eva",
			email: `${actorUserId}@fotbalek.invalid`,
		})
		const stored = rows.map(([entity, summary]) => ({
			id: crypto.randomUUID(),
			actorUserId,
			actorName: "Fotbálek (automaticky)",
			entity,
			entityId: "x",
			action: "update",
			summary,
		}))
		for (const row of stored) await db.insert(change).values(row)
		const english = env.TEST_MIGRATIONS.find(({ name }) =>
			name.startsWith("0008"),
		)
		for (const query of english!.queries) await env.DB.prepare(query).run()
		const after = await db
			.select()
			.from(change)
			.where(eq(change.actorUserId, actorUserId))
		return stored.map(({ id }) => after.find((row) => row.id === id)!)
	}
	const summaries = async (rows: [Entity, string][]) =>
		(await run(rows)).map(({ summary }) => summary)

	it("get the words the app writes now", async () => {
		const lines: [Entity, string, string][] = [
			["match", "Zapsán zápas Eva 10:7 Petr", "Recorded match Eva 10:7 Petr"],
			["match", "Upraven zápas Eva 10:7 Petr", "Edited match Eva 10:7 Petr"],
			["match", "Smazán zápas Eva 10:7 Petr", "Deleted match Eva 10:7 Petr"],
			[
				"match",
				"Zrušen rozehraný zápas Eva 1:0 Petr",
				"Canceled live match Eva 1:0 Petr",
			],
			[
				"match",
				"Vrácen vítězný gól: Eva 10:7 Petr",
				"Undone winning goal: Eva 10:7 Petr",
			],
			[
				"match",
				"Smazán zápas Eva 10:7 Petr; turnaj Turnaj 1: zrušeno ruční pořadí pavouka",
				"Deleted match Eva 10:7 Petr; tournament Turnaj 1: bracket order reset",
			],
			["player", "Přidán hráč Eva", "Added player Eva"],
			["player", "Smazán hráč Eva", "Deleted player Eva"],
			["player", "Eva přejmenován na Evka", "Renamed player Eva to Evka"],
			["player", "Sloučeni hráči „Eva“ a Evka", "Merged player Eva into Evka"],
			["tournament", "Založen turnaj Turnaj 1", "Created tournament Turnaj 1"],
			["tournament", "Smazán turnaj Turnaj 1", "Deleted tournament Turnaj 1"],
			[
				"tournament",
				"Turnaj Turnaj 1: přidán Eva",
				"Tournament Turnaj 1: added Eva",
			],
			[
				"tournament",
				"Turnaj Liga: odebrán Eva",
				"Tournament Liga: removed Eva",
			],
			[
				"tournament",
				"Turnaj Liga: upraven pavouk",
				"Tournament Liga: changed bracket order",
			],
			[
				"tournament",
				"Turnaj Turnaj 1 přejmenován na Liga",
				"Renamed tournament Turnaj 1 to Liga",
			],
			[
				"tournament",
				"Turnaj Liga přejmenován na Pohár, formát skupina + pavouk",
				"Renamed tournament Liga to Pohár, format changed to group + knockout",
			],
			[
				"tournament",
				"Turnaj Liga: formát pavouk",
				"Tournament Liga: format changed to knockout",
			],
			[
				"tournament",
				"Turnaj Liga: formát každý s každým",
				"Tournament Liga: format changed to round robin",
			],
			["account", "Nový správce: Eva", "New admin: Eva"],
			["account", "Nový účet: Eva", "New account: Eva"],
			["account", "Obnova účtu odeslána: Eva", "Recovery link created: Eva"],
			["account", "Obnova účtu: Eva", "Account restored: Eva"],
			["account", "Pozvánka vytvořena: Eva", "Invite created: Eva"],
			["account", "Odebrán přístup: Eva", "Access removed: Eva"],
		]

		expect(
			await summaries(lines.map(([entity, czech]) => [entity, czech])),
		).toEqual(lines.map(([, , english]) => english))
	})

	it("untangle repeated undos like the app does", async () => {
		expect(
			await summaries([
				["match", "Vráceno: Upraven zápas A 10:7 B"],
				["match", "Vráceno: Vráceno: Upraven zápas A 10:7 B"],
				["match", "Vráceno: Vráceno: Vráceno: Upraven zápas A 10:7 B"],
				["match", "Vráceno: Smazán zápas A 10:7 B"],
				["match", "Vráceno: Vráceno: Smazán zápas A 10:7 B"],
				["player", "Vráceno: Eva přejmenován na Evka"],
				["tournament", "Vráceno: Turnaj Liga přejmenován na Pohár"],
			]),
		).toEqual([
			"Undone: Edited match A 10:7 B",
			"Redone: Edited match A 10:7 B",
			"Undone: Edited match A 10:7 B",
			"Restored match A 10:7 B",
			"Deleted match A 10:7 B",
			"Undone: Renamed player Eva to Evka",
			"Undone: Renamed tournament Liga to Pohár",
		])
	})

	it("leave English lines alone and rename the automatic actor", async () => {
		const [row] = await run([["match", "Recorded match Eva 10:7 Petr"]])

		expect(row).toMatchObject({
			summary: "Recorded match Eva 10:7 Petr",
			actorName: "Fotbálek (automatic)",
		})
	})
})
