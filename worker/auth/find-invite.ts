import { eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { invite, user } from "../db/schema"
import type { Env } from "../env"
import { Refusal } from "../refusal"
import { hashInviteToken, isSetupToken } from "./invite-token"

type FindInviteParams = { db: Db; env: Env; token: string }

export const INVITE_USED = "This invite has already been used."

export const HAS_ADMIN = "Fotbálek already has an admin."

export const INVITE_MISSING = "This invite doesn't exist."

export const findInvite = async ({ db, env, token }: FindInviteParams) => {
	if (await isSetupToken({ env, token })) {
		// Once there is an admin the setup token is just another unknown token.
		if ((await db.$count(user)) > 0) throw new Refusal(404, INVITE_MISSING)
		return { kind: "setup" as const }
	}
	const found = await db
		.select()
		.from(invite)
		.where(eq(invite.id, await hashInviteToken(token)))
		.get()
	if (!found) throw new Refusal(404, INVITE_MISSING)
	if (found.usedAt !== null) throw new Refusal(410, INVITE_USED)
	if (found.expiresAt <= Date.now()) {
		throw new Refusal(410, "This invite has expired.")
	}
	return found
}
