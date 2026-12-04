import { and, eq, gt, isNull } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { invite } from "../db/schema"
import { Refusal } from "../refusal"
import { INVITE_USED } from "./find-invite"

type SpendInviteParams = {
	db: Db
	inviteId: string
	write: () => Promise<unknown>
}

export const spendInvite = async ({
	db,
	inviteId,
	write,
}: SpendInviteParams) => {
	const claimedAt = Date.now()
	const claimed = await db
		.update(invite)
		.set({ usedAt: claimedAt })
		.where(
			and(
				eq(invite.id, inviteId),
				isNull(invite.usedAt),
				gt(invite.expiresAt, claimedAt),
			),
		)
		.returning({ id: invite.id })
	if (claimed.length === 0) throw new Refusal(410, INVITE_USED)
	try {
		await write()
	} catch (error) {
		await db
			.update(invite)
			.set({ usedAt: null })
			.where(and(eq(invite.id, inviteId), eq(invite.usedAt, claimedAt)))
		throw error
	}
}
