import type { Env } from "../env"
import { oauthApi } from "./oauth"

type UserAgentsParams = { env: Env; userId: string }
type DisconnectParams = UserAgentsParams & { id: string }

const grantsOf = async ({ env, userId }: UserAgentsParams) => {
	const oauth = oauthApi(env)
	const grants = []
	let cursor: string | undefined
	do {
		const page = await oauth.listUserGrants(userId, { cursor })
		grants.push(...page.items)
		cursor = page.cursor
	} while (cursor)
	return grants
}

// Agents allowed to act for this user, newest first.
export const listConnections = async (params: UserAgentsParams) =>
	(await grantsOf(params))
		.map(({ id, metadata, createdAt }) => ({
			id,
			name: (metadata as { clientName: string }).clientName,
			connectedAt: createdAt * 1000,
		}))
		.toSorted((a, b) => b.connectedAt - a.connectedAt)

export const disconnect = ({ env, userId, id }: DisconnectParams) =>
	oauthApi(env).revokeGrant(id, userId)

export const disconnectAll = async (params: UserAgentsParams) => {
	const grants = await grantsOf(params)
	await Promise.all(grants.map(({ id }) => disconnect({ ...params, id })))
}
