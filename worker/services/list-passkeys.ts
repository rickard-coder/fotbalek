import { asc, eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { passkey } from "../db/schema"

type ListPasskeysParams = { db: Db; userId: string }

// What a person tells their passkeys apart by; the keys themselves never leave the database.
export const listPasskeys = async ({ db, userId }: ListPasskeysParams) => {
	const rows = await db
		.select({
			id: passkey.id,
			name: passkey.name,
			createdAt: passkey.createdAt,
		})
		.from(passkey)
		.where(eq(passkey.userId, userId))
		.orderBy(asc(passkey.createdAt))
	return rows.map((row) => ({
		...row,
		createdAt: row.createdAt?.getTime() ?? null,
	}))
}
