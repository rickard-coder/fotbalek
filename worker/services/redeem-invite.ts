import { and, eq, gt, isNull } from "drizzle-orm"
import { z } from "zod"
import { choosePlayer } from "../auth/choose-player"
import { getAccount } from "../auth/find-account"
import { findInvite, INVITE_USED } from "../auth/find-invite"
import type { Db } from "../db/get-db"
import { invite, user } from "../db/schema"
import type { Env } from "../env"
import { changeInsert } from "../history/record-change"
import { Refusal } from "../refusal"

export const redeemInviteInput = z.object({
	token: z.string().min(1),
	playerId: z.string().min(1).optional(),
	newPlayerName: z.string().optional(),
})

export type RedeemInviteParams = z.infer<typeof redeemInviteInput> & {
	db: Db
	env: Env
}
type ClaimInviteParams = { db: Db; inviteId: string }
type RecoverAccountParams = ClaimInviteParams & { userId: string }

const NEW_ACCOUNT_SUMMARY = { setup: "Nový správce", join: "Nový účet" }

const claimInvite = async ({ db, inviteId }: ClaimInviteParams) => {
	const now = Date.now()
	const claimed = await db
		.update(invite)
		.set({ usedAt: now })
		.where(
			and(
				eq(invite.id, inviteId),
				isNull(invite.usedAt),
				gt(invite.expiresAt, now),
			),
		)
		.returning({ id: invite.id })
	if (claimed.length === 0) throw new Refusal(410, INVITE_USED)
}

const recoverAccount = async ({
	db,
	inviteId,
	userId,
}: RecoverAccountParams) => {
	const account = await getAccount({ db, userId })
	await claimInvite({ db, inviteId })
	await db.batch([
		db.update(user).set({ accessRemovedAt: null }).where(eq(user.id, userId)),
		changeInsert({
			db,
			actor: account,
			entity: "account",
			entityId: userId,
			action: "recovery",
			summary: `Obnova účtu: ${account.name}`,
			before: null,
			after: null,
		}),
	])
	return getAccount({ db, userId })
}

export const redeemInvite = async ({
	db,
	env,
	token,
	playerId,
	newPlayerName,
}: RedeemInviteParams) => {
	const found = await findInvite({ db, env, token })
	if (found.kind === "recovery") {
		return recoverAccount({ db, inviteId: found.id, userId: found.userId! })
	}
	const chosen = await choosePlayer({ db, playerId, newPlayerName })
	if (found.kind === "join") await claimInvite({ db, inviteId: found.id })
	const userId = crypto.randomUUID()
	const accountWrites = [
		db.insert(user).values({
			id: userId,
			name: chosen.name,
			email: `${userId}@fotbalek.invalid`,
			playerId: chosen.id,
			role: found.kind === "setup" ? "admin" : "member",
		}),
		changeInsert({
			db,
			actor: { id: userId, name: chosen.name },
			entity: "account",
			entityId: userId,
			action: found.kind,
			summary: `${NEW_ACCOUNT_SUMMARY[found.kind]}: ${chosen.name}`,
			before: null,
			after: null,
		}),
	] as const
	await db.batch(
		chosen.insert ? [chosen.insert, ...accountWrites] : accountWrites,
	)
	return getAccount({ db, userId })
}
