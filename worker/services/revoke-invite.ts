import { and, eq, gt, isNull } from "drizzle-orm"
import { INVITE_MISSING } from "../auth/find-invite"
import type { Db } from "../db/get-db"
import { invite } from "../db/schema"
import type { Viewer } from "../domain/permissions"
import { Refusal } from "../refusal"

type RevokeInviteParams = { db: Db; actor: Viewer; id: string }

export const REVOKE_ONLY =
	"Only the person who made this invite or the admin can cancel it."

// A revoked invite simply expires now.
export const revokeInvite = async ({ db, actor, id }: RevokeInviteParams) => {
	const found = await db.select().from(invite).where(eq(invite.id, id)).get()
	if (!found) throw new Refusal(404, INVITE_MISSING)
	if (actor.role !== "admin" && found.createdBy !== actor.id) {
		throw new Refusal(403, REVOKE_ONLY)
	}
	const now = Date.now()
	const [revoked] = await db
		.update(invite)
		.set({ expiresAt: now })
		.where(
			and(eq(invite.id, id), isNull(invite.usedAt), gt(invite.expiresAt, now)),
		)
		.returning({ id: invite.id })
	if (!revoked) throw new Refusal(410, "This invite is no longer valid.")
}
