import { and, eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { passkey } from "../db/schema"
import { Refusal } from "../refusal"

type DeletePasskeyParams = { db: Db; userId: string; id: string }

export const deletePasskey = async ({
	db,
	userId,
	id,
}: DeletePasskeyParams) => {
	const [deleted] = await db
		.delete(passkey)
		.where(and(eq(passkey.id, id), eq(passkey.userId, userId)))
		.returning({ id: passkey.id })
	if (!deleted) throw new Refusal(404, "This passkey doesn't exist.")
}
