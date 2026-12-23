import { and, desc, eq, gt } from "drizzle-orm"
import { findAccount } from "../auth/find-account"
import type { SessionUser } from "../auth/require-user"
import type { Db } from "../db/get-db"
import { agent } from "../db/schema"
import { Refusal } from "../refusal"

type UserParams = { db: Db; userId: string }
type ConnectionParams = UserParams & { id: string }
type ListConnectionsParams = UserParams & { grantedIds: Promise<Set<string>> }
type ConnectParams = UserParams & { clientId: string; clientName: string }

// Slides with use, like a browser session: an agent unused for 30 days signs in again.
export const CONNECTION_S = 30 * 24 * 60 * 60

const MAX_CLIENT_NAME = 80
const KV_LAG_MS = 5 * 60 * 1000

const newExpiry = () => Date.now() + CONNECTION_S * 1000

const isOwn = ({ userId, id }: Omit<ConnectionParams, "db">) =>
	and(eq(agent.id, id), eq(agent.userId, userId))

// A client that publishes its own metadata has a URL for an id, shared by all
// its installations; a registered one is a single installation.
const isShared = (clientId: string) => clientId.startsWith("https://")

// Tokens live in KV, which may lag behind by a minute, so whether an agent may
// still act for its user is decided by its row here.
export const connect = async (params: ConnectParams) => {
	const { db, userId, clientId, clientName } = params
	const id = crypto.randomUUID()
	const insert = db.insert(agent).values({
		id,
		userId,
		clientId,
		clientName: clientName.slice(0, MAX_CLIENT_NAME),
		expiresAt: newExpiry(),
	})
	if (isShared(clientId)) await insert
	else {
		await db.batch([
			db
				.delete(agent)
				.where(and(eq(agent.userId, userId), eq(agent.clientId, clientId))),
			insert,
		])
	}
	return id
}

// Whose agent this is, or null once it was disconnected or its user lost access.
export const connectedUser = async ({
	db,
	userId,
	id,
}: ConnectionParams): Promise<SessionUser | null> => {
	const [account, row] = await Promise.all([
		findAccount({ db, userId }),
		db
			.select({ id: agent.id })
			.from(agent)
			.where(and(isOwn({ userId, id }), gt(agent.expiresAt, Date.now())))
			.get(),
	])
	if (!row || !account || account.accessRemovedAt) return null
	const { name, playerId, role } = account
	return { id: userId, name, playerId, role }
}

export const extendConnection = ({ db, userId, id }: ConnectionParams) =>
	db.update(agent).set({ expiresAt: newExpiry() }).where(isOwn({ userId, id }))

// Newest first. An agent that signed out by itself only gives up its grant in
// KV, so one without a grant is left out, unless KV may not list it yet.
export const listConnections = async ({
	db,
	userId,
	grantedIds,
}: ListConnectionsParams) => {
	const now = Date.now()
	const [rows, granted] = await Promise.all([
		db
			.select({
				id: agent.id,
				name: agent.clientName,
				connectedAt: agent.createdAt,
			})
			.from(agent)
			.where(and(eq(agent.userId, userId), gt(agent.expiresAt, now)))
			.orderBy(desc(agent.createdAt)),
		grantedIds,
	])
	return rows.filter(
		({ id, connectedAt }) => granted.has(id) || now - connectedAt < KV_LAG_MS,
	)
}

export const disconnect = async ({ db, userId, id }: ConnectionParams) => {
	const [gone] = await db
		.delete(agent)
		.where(isOwn({ userId, id }))
		.returning({ id: agent.id })
	if (!gone) throw new Refusal(404, "This agent is no longer connected.")
}
