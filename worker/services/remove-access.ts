import { eq } from "drizzle-orm"
import { getAccount } from "../auth/find-account"
import type { Db } from "../db/get-db"
import { passkey, session, user } from "../db/schema"
import { type Actor, changeInsert } from "../history/record-change"
import { Refusal } from "../refusal"

type RemoveAccessParams = { db: Db; actor: Actor; userId: string }

export const removeAccess = async ({
	db,
	actor,
	userId,
}: RemoveAccessParams) => {
	if (userId === actor.id) {
		throw new Refusal(400, "Sám sobě přístup odebrat nemůžeš.")
	}
	const account = await getAccount({ db, userId })
	await db.batch([
		db
			.update(user)
			.set({ accessRemovedAt: new Date() })
			.where(eq(user.id, userId)),
		db.delete(passkey).where(eq(passkey.userId, userId)),
		db.delete(session).where(eq(session.userId, userId)),
		changeInsert({
			db,
			actor,
			entity: "account",
			entityId: userId,
			action: "remove_access",
			summary: `Odebrán přístup: ${account.name}`,
			before: null,
			after: null,
		}),
	])
}
