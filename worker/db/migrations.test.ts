import { applyD1Migrations } from "cloudflare:test"
import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { expect, it } from "vitest"
import { getDb } from "./get-db"
import { match, matchPlayer, matchSegment, player, user } from "./schema"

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
	await db.insert(match).values({
		id: "m1",
		mode: "1v1",
		status: "finished",
		scoreBlue: 10,
		scoreOrange: 4,
		playedAt: 1,
		createdBy: "u1",
		updatedAt: 1,
	})
	await db.insert(matchPlayer).values([
		{ matchId: "m1", side: "blue", position: 0, playerId: "p1" },
		{ matchId: "m1", side: "orange", position: 0, playerId: "p2" },
	])
	await db
		.insert(matchSegment)
		.values({ id: "s1", matchId: "m1", startedAt: 0, endedAt: 1 })

	await applyD1Migrations(env.DB, after)

	expect(await db.select().from(match).where(eq(match.id, "m1"))).toHaveLength(
		1,
	)
	expect(
		await db.select().from(matchPlayer).where(eq(matchPlayer.matchId, "m1")),
	).toHaveLength(2)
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
