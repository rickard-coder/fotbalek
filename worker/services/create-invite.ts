import { and, eq, gt, isNull, sql } from "drizzle-orm"
import { getAccount } from "../auth/find-account"
import { hashInviteToken, newInviteToken } from "../auth/invite-token"
import type { Db } from "../db/get-db"
import { invite } from "../db/schema"
import type { Viewer } from "../domain/permissions"
import type { Env } from "../env"
import { type Actor, changeInsert } from "../history/record-change"
import { sqliteMessageOf } from "../history/refuse-conflict"
import { Refusal } from "../refusal"

const DAY_MS = 24 * 60 * 60 * 1000

// A recovery link signs straight into an account, so it lives a day; a join link a week.
export const RECOVERY_INVITE_MS = DAY_MS
export const JOIN_INVITE_MS = 7 * DAY_MS
export const MAX_OPEN_JOIN_INVITES = 5

const TOO_MANY_INVITES = "You have too many open invites. Cancel one first."

type CreateInviteParams = {
	db: Db
	env: Env
	actor: Actor & Pick<Viewer, "role">
	recoveryFor?: string
}
type ExpiryParams = { db: Db; actorId: string; now: number }

// A member's join invite gets no expiry, and so fails NOT NULL, once they
// already have the maximum open; checked in the insert itself, so two at once can't both pass.
const cappedExpiry = ({ db, actorId, now }: ExpiryParams) => {
	const open = db.$count(
		invite,
		and(
			eq(invite.createdBy, actorId),
			eq(invite.kind, "join"),
			isNull(invite.usedAt),
			gt(invite.expiresAt, now),
		),
	)
	return sql<number>`case when ${open} < ${MAX_OPEN_JOIN_INVITES} then ${now + JOIN_INVITE_MS} end`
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
	const id = await hashInviteToken(token)
	const now = Date.now()
	const expiresAt =
		recovered !== null
			? now + RECOVERY_INVITE_MS
			: actor.role === "admin"
				? now + JOIN_INVITE_MS
				: cappedExpiry({ db, actorId: actor.id, now })
	await db
		.batch([
			db.insert(invite).values({
				id,
				kind: recovered === null ? "join" : "recovery",
				userId: recoveryFor,
				createdBy: actor.id,
				createdAt: now,
				expiresAt,
			}),
			changeInsert({
				db,
				actor,
				entity: "account",
				entityId: recovered?.id ?? actor.id,
				action: recovered === null ? "invite" : "recovery_invite",
				summary:
					recovered === null
						? `Invite created: ${actor.name}`
						: `Recovery link created: ${recovered.name}`,
				before: null,
				after: null,
			}),
		])
		.catch((error) => {
			if (
				sqliteMessageOf(error).includes(
					"NOT NULL constraint failed: invite.expires_at",
				)
			) {
				throw new Refusal(409, TOO_MANY_INVITES)
			}
			throw error
		})
	return { id, url: `${env.APP_URL}/pozvanka/${token}` }
}
