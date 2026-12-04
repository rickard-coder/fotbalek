import { getAccount } from "../auth/find-account"
import { hashInviteToken, newInviteToken } from "../auth/invite-token"
import type { Db } from "../db/get-db"
import { invite } from "../db/schema"
import type { Env } from "../env"
import { type Actor, changeInsert } from "../history/record-change"

const INVITE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000

type CreateInviteParams = {
	db: Db
	env: Env
	actor: Actor
	recoveryFor?: string
}

export const createInvite = async ({
	db,
	env,
	actor,
	recoveryFor,
}: CreateInviteParams) => {
	const recovered =
		recoveryFor === undefined
			? null
			: await getAccount({ db, userId: recoveryFor })
	const token = newInviteToken()
	const now = Date.now()
	await db.batch([
		db.insert(invite).values({
			id: await hashInviteToken(token),
			kind: recovered === null ? "join" : "recovery",
			userId: recoveryFor,
			createdBy: actor.id,
			createdAt: now,
			expiresAt: now + INVITE_LIFETIME_MS,
		}),
		changeInsert({
			db,
			actor,
			entity: "account",
			entityId: recovered?.id ?? actor.id,
			action: recovered === null ? "invite" : "recovery_invite",
			summary:
				recovered === null
					? `Pozvánka vytvořena: ${actor.name}`
					: `Obnova účtu odeslána: ${recovered.name}`,
			before: null,
			after: null,
		}),
	])
	return { url: `${env.APP_URL}/pozvanka/${token}` }
}
