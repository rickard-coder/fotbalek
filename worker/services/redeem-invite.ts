import { eq } from "drizzle-orm"
import { z } from "zod"
import { choosePlayer, PLAYER_HAS_ACCOUNT } from "../auth/choose-player"
import { getAccount } from "../auth/find-account"
import { findInvite, HAS_ADMIN } from "../auth/find-invite"
import { spendInvite } from "../auth/spend-invite"
import type { Db } from "../db/get-db"
import { user } from "../db/schema"
import type { Env } from "../env"
import { changeInsert } from "../history/record-change"
import { sqliteMessageOf } from "../history/refuse-conflict"
import { Refusal } from "../refusal"
import { nameTaken } from "./check-player-name"

export const redeemInviteInput = z.object({
	token: z.string().min(1).max(200),
	playerId: z.string().min(1).max(64).optional(),
	// Bounded before the name is cleaned and checked.
	newPlayerName: z.string().max(200).optional(),
})

export type RedeemInviteParams = z.infer<typeof redeemInviteInput> & {
	db: Db
	env: Env
}
type RecoverAccountParams = { db: Db; inviteId: string; userId: string }
type ConflictRefusalParams = { error: unknown; name: string }

const NEW_ACCOUNT_SUMMARY = { setup: "New admin", join: "New account" }

const conflictRefusal = ({ error, name }: ConflictRefusalParams) => {
	const message = sqliteMessageOf(error)
	if (message.includes("UNIQUE constraint failed: user.player_id")) {
		return new Refusal(409, PLAYER_HAS_ACCOUNT)
	}
	if (message.includes("UNIQUE constraint failed: player.name_key")) {
		return new Refusal(409, nameTaken(name))
	}
	if (message.includes("UNIQUE constraint failed: user.role")) {
		return new Refusal(409, HAS_ADMIN)
	}
	return error
}

const recoverAccount = async ({
	db,
	inviteId,
	userId,
}: RecoverAccountParams) => {
	const account = await getAccount({ db, userId })
	await spendInvite({
		db,
		inviteId,
		write: () =>
			db.batch([
				db
					.update(user)
					.set({ accessRemovedAt: null })
					.where(eq(user.id, userId)),
				changeInsert({
					db,
					actor: account,
					entity: "account",
					entityId: userId,
					action: "recovery",
					summary: `Account restored: ${account.name}`,
					before: null,
					after: null,
				}),
			]),
	})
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
	const write = () =>
		db.batch(chosen.insert ? [chosen.insert, ...accountWrites] : accountWrites)
	try {
		await (found.kind === "join"
			? spendInvite({ db, inviteId: found.id, write })
			: write())
	} catch (error) {
		throw conflictRefusal({ error, name: chosen.name })
	}
	return getAccount({ db, userId })
}
