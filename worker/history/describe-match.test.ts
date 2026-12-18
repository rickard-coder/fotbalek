import { env } from "cloudflare:workers"
import { beforeAll, expect, it } from "vitest"
import { applyTestMigrations } from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { player } from "../db/schema"
import { describeMatch } from "./describe-match"

const db = getDb(env)

const NAMES = {
	novak: "Honza Novák",
	martinek: "Honza Martinek",
	eva: "Eva Malá",
	ondra: "Ondra Svoboda",
	petr: "Petr Dvořák",
}

beforeAll(async () => {
	await applyTestMigrations()
	await db.insert(player).values(
		Object.entries(NAMES).map(([id, name]) => ({
			id,
			name,
			nameKey: name.toLocaleLowerCase("cs"),
		})),
	)
})

it("names players by first name", async () => {
	expect(
		await describeMatch({
			db,
			blue: ["eva"],
			orange: ["ondra"],
			scoreBlue: 10,
			scoreOrange: 7,
		}),
	).toBe("Eva 10:7 Ondra")
})

it("tells apart two players who share a first name", async () => {
	expect(
		await describeMatch({
			db,
			blue: ["novak"],
			orange: ["martinek"],
			scoreBlue: 10,
			scoreOrange: 5,
		}),
	).toBe("Honza N. 10:5 Honza M.")
})
