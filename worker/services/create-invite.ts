import { getAccount } from "../auth/find-account"
import { hashInviteToken, newInviteToken } from "../auth/invite-token"
import type { Db } from "../db/get-db"
import { invite } from "../db/schema"
import type { Env } from "../env"

const INVITE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000

type CreateInviteParams = {
	db: Db
	env: Env
	createdBy: string
	recoveryFor?: string
}

export const createInvite = async ({
	db,
	env,
	createdBy,
	recoveryFor,
}: CreateInviteParams) => {
	if (recoveryFor !== undefined) await getAccount({ db, userId: recoveryFor })
	const token = newInviteToken()
	const now = Date.now()
	await db.insert(invite).values({
		id: await hashInviteToken(token),
		kind: recoveryFor === undefined ? "join" : "recovery",
		userId: recoveryFor,
		createdBy,
		createdAt: now,
		expiresAt: now + INVITE_LIFETIME_MS,
	})
	return { url: `${env.APP_URL}/pozvanka/${token}` }
}
