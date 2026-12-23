import { eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { session } from "../db/schema"

type SignOutDevicesParams = { db: Db; userId: string }

// Ends every browser session of the user. Connected agents hold their own tokens and stay.
export const signOutDevices = async ({ db, userId }: SignOutDevicesParams) => {
	const ended = await db
		.delete(session)
		.where(eq(session.userId, userId))
		.returning({ id: session.id })
	return { signedOut: ended.length }
}
