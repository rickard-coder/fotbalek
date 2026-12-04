import { eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { invite, user } from "../db/schema"
import type { Env } from "../env"
import { Refusal } from "../refusal"
import { hashInviteToken, isSetupToken } from "./invite-token"

type FindInviteParams = { db: Db; env: Env; token: string }

export const INVITE_USED = "Pozvánka už byla použita."

export const HAS_ADMIN = "Fotbálek už má správce."

export const findInvite = async ({ db, env, token }: FindInviteParams) => {
	if (await isSetupToken({ env, token })) {
		if ((await db.$count(user)) > 0) throw new Refusal(409, HAS_ADMIN)
		return { kind: "setup" as const }
	}
	const found = await db
		.select()
		.from(invite)
		.where(eq(invite.id, await hashInviteToken(token)))
		.get()
	if (!found) throw new Refusal(404, "Pozvánka neexistuje.")
	if (found.usedAt !== null) throw new Refusal(410, INVITE_USED)
	if (found.expiresAt <= Date.now()) {
		throw new Refusal(410, "Pozvánka vypršela.")
	}
	return found
}
