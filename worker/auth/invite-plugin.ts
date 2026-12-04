import type { BetterAuthPlugin } from "better-auth"
import {
	APIError,
	createAuthEndpoint,
	formCsrfMiddleware,
} from "better-auth/api"
import { setSessionCookie } from "better-auth/cookies"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { Refusal } from "../refusal"
import {
	type RedeemInviteParams,
	redeemInvite,
	redeemInviteInput,
} from "../services/redeem-invite"

type InvitePluginParams = { env: Env }

const redeemOrRefuse = async (params: RedeemInviteParams) => {
	try {
		return await redeemInvite(params)
	} catch (error) {
		if (error instanceof Refusal) {
			throw new APIError(error.status, { message: error.message })
		}
		throw error
	}
}

export const invitePlugin = ({ env }: InvitePluginParams) =>
	({
		id: "invite",
		endpoints: {
			redeemInvite: createAuthEndpoint(
				"/invite/redeem",
				{ method: "POST", body: redeemInviteInput, use: [formCsrfMiddleware] },
				async (ctx) => {
					const { id, name, playerId, role } = await redeemOrRefuse({
						db: getDb(env),
						env,
						...ctx.body,
					})
					const { internalAdapter } = ctx.context
					const user = await internalAdapter.findUserById(id)
					const session = await internalAdapter.createSession(id)
					await setSessionCookie(ctx, { session, user: user! })
					return ctx.json({ user: { id, name, playerId, role } })
				},
			),
		},
	}) satisfies BetterAuthPlugin
