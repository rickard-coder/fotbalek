import type { Context } from "hono"
import { createMiddleware } from "hono/factory"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { Refusal } from "../refusal"
import { createAuth } from "./create-auth"
import { findAccount } from "./find-account"

type GetSessionUserParams = { env: Env; headers: Headers }

export type SessionUser = {
	id: string
	name: string
	playerId: string
	role: "admin" | "member"
}

type UserEnv = { Bindings: Env; Variables: { user: SessionUser } }

export const getSessionUser = async ({
	env,
	headers,
}: GetSessionUserParams): Promise<SessionUser | null> => {
	if (env.AGENT_USER) return env.AGENT_USER
	const signedIn = await createAuth(env).api.getSession({ headers })
	if (!signedIn) return null
	const account = await findAccount({
		db: getDb(env),
		userId: signedIn.user.id,
	})
	if (!account || account.accessRemovedAt) return null
	const { id, name, playerId, role } = account
	return { id, name, playerId, role }
}

const signedInUser = async (c: Context<UserEnv>) => {
	const sessionUser = await getSessionUser({
		env: c.env,
		headers: c.req.raw.headers,
	})
	if (!sessionUser) throw new Refusal(401, "Pro tuhle akci se přihlas.")
	return sessionUser
}

export const requireUser = createMiddleware<UserEnv>(async (c, next) => {
	c.set("user", await signedInUser(c))
	await next()
})

export const requireAdmin = createMiddleware<UserEnv>(async (c, next) => {
	const sessionUser = await signedInUser(c)
	if (sessionUser.role !== "admin") {
		throw new Refusal(403, "Tohle může jen správce.")
	}
	c.set("user", sessionUser)
	await next()
})
