import { sql } from "drizzle-orm"
import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	uniqueIndex,
} from "drizzle-orm/sqlite-core"
import type { RoleSwap } from "../domain/positions"

const MATCH_MODES = ["1v1", "2v2", "2v1"] as const
const TOURNAMENT_MODES = ["1v1", "2v2"] as const
const SIDES = ["blue", "orange"] as const
const ROLES = ["defense", "attack"] as const

const id = () =>
	text("id")
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID())
const createdAt = () =>
	integer("created_at")
		.notNull()
		.$defaultFn(() => Date.now())
const version = () => integer("version").notNull().default(1)
const authTimestamp = (name: string) => integer(name, { mode: "timestamp_ms" })
const authTimestampNow = (name: string) =>
	authTimestamp(name)
		.default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
		.notNull()

export const player = sqliteTable(
	"player",
	{
		id: id(),
		name: text("name").notNull(),
		nameKey: text("name_key").notNull(),
		createdAt: createdAt(),
		hiddenAt: integer("hidden_at"),
		deletedAt: integer("deleted_at"),
		version: version(),
	},
	(t) => [
		uniqueIndex("player_visible_name_key_unique")
			.on(t.nameKey)
			.where(sql`${t.hiddenAt} IS NULL AND ${t.deletedAt} IS NULL`),
	],
)

export const tournament = sqliteTable("tournament", {
	id: id(),
	name: text("name").notNull(),
	format: text("format", {
		enum: ["round_robin", "knockout", "group_knockout"],
	}).notNull(),
	mode: text("mode", { enum: TOURNAMENT_MODES }).notNull(),
	bracketOrder: text("bracket_order", { mode: "json" }).$type<string[]>(),
	createdBy: text("created_by")
		.notNull()
		.references(() => user.id),
	createdAt: createdAt(),
	deletedAt: integer("deleted_at"),
	version: version(),
})

export const entrant = sqliteTable(
	"entrant",
	{
		id: id(),
		tournamentId: text("tournament_id")
			.notNull()
			.references(() => tournament.id, { onDelete: "cascade" }),
		playerAId: text("player_a_id")
			.notNull()
			.references(() => player.id),
		playerBId: text("player_b_id").references(() => player.id),
		seed: integer("seed").notNull(),
		removedAt: integer("removed_at"),
		withdrawnAt: integer("withdrawn_at"),
	},
	(t) => [index("entrant_tournament_id_idx").on(t.tournamentId)],
)

export const match = sqliteTable(
	"match",
	{
		id: id(),
		mode: text("mode", { enum: MATCH_MODES }).notNull(),
		status: text("status", { enum: ["live", "paused", "finished"] }).notNull(),
		scoreBlue: integer("score_blue").notNull().default(0),
		scoreOrange: integer("score_orange").notNull().default(0),
		goalLog: text("goal_log", { mode: "json" })
			.$type<(typeof SIDES)[number][]>()
			.notNull()
			.default([]),
		roleSwaps: text("role_swaps", { mode: "json" })
			.$type<RoleSwap[]>()
			.notNull()
			.default([]),
		lastScoreAt: integer("last_score_at"),
		playedAt: integer("played_at").notNull(),
		durationMs: integer("duration_ms"),
		tournamentId: text("tournament_id").references(() => tournament.id, {
			onDelete: "set null",
		}),
		stage: text("stage", { enum: ["group", "bracket"] }),
		bracketRound: integer("bracket_round"),
		bracketSlot: integer("bracket_slot"),
		blueEntrantId: text("blue_entrant_id").references(() => entrant.id, {
			onDelete: "set null",
		}),
		orangeEntrantId: text("orange_entrant_id").references(() => entrant.id, {
			onDelete: "set null",
		}),
		createdBy: text("created_by")
			.notNull()
			.references(() => user.id),
		createdAt: createdAt(),
		updatedAt: integer("updated_at").notNull(),
		deletedAt: integer("deleted_at"),
		version: version(),
	},
	(t) => [
		index("match_played_at_idx").on(t.playedAt),
		index("match_tournament_id_idx").on(t.tournamentId),
		index("match_status_played_at_idx").on(
			t.status,
			t.playedAt,
			t.createdAt,
			t.id,
		),
	],
)

export const matchPlayer = sqliteTable(
	"match_player",
	{
		matchId: text("match_id")
			.notNull()
			.references(() => match.id, { onDelete: "cascade" }),
		side: text("side", { enum: SIDES }).notNull(),
		position: integer("position").$type<0 | 1>().notNull(),
		playerId: text("player_id")
			.notNull()
			.references(() => player.id),
		// The starting position, set only on a two-player side of a 2v2 / 2v1 match.
		role: text("role", { enum: ROLES }),
	},
	(t) => [
		primaryKey({ columns: [t.matchId, t.side, t.position] }),
		index("match_player_player_id_idx").on(t.playerId),
	],
)

export const matchSegment = sqliteTable(
	"match_segment",
	{
		id: id(),
		matchId: text("match_id")
			.notNull()
			.references(() => match.id, { onDelete: "cascade" }),
		startedAt: integer("started_at").notNull(),
		endedAt: integer("ended_at"),
	},
	(t) => [index("match_segment_match_id_idx").on(t.matchId)],
)

export const invite = sqliteTable("invite", {
	id: text("id").primaryKey(),
	kind: text("kind", { enum: ["join", "recovery"] }).notNull(),
	userId: text("user_id").references(() => user.id),
	createdBy: text("created_by")
		.notNull()
		.references(() => user.id),
	createdAt: createdAt(),
	expiresAt: integer("expires_at").notNull(),
	usedAt: integer("used_at"),
})

export const change = sqliteTable(
	"change",
	{
		id: id(),
		at: integer("at")
			.notNull()
			.$defaultFn(() => Date.now()),
		actorUserId: text("actor_user_id")
			.notNull()
			.references(() => user.id),
		actorName: text("actor_name").notNull(),
		entity: text("entity", {
			enum: ["match", "player", "tournament", "account"],
		}).notNull(),
		entityId: text("entity_id").notNull(),
		action: text("action").notNull(),
		summary: text("summary").notNull(),
		before: text("before", { mode: "json" }),
		after: text("after", { mode: "json" }),
		revertedAt: integer("reverted_at"),
		revertedBy: text("reverted_by").references(() => user.id),
	},
	(t) => [
		index("change_at_idx").on(t.at),
		index("change_entity_idx").on(t.entity, t.entityId),
	],
)

export const user = sqliteTable(
	"user",
	{
		id: text("id").primaryKey(),
		name: text("name").notNull(),
		email: text("email").notNull().unique(),
		emailVerified: integer("email_verified", { mode: "boolean" })
			.default(false)
			.notNull(),
		image: text("image"),
		createdAt: authTimestampNow("created_at"),
		updatedAt: authTimestampNow("updated_at").$onUpdate(() => new Date()),
		playerId: text("player_id").references(() => player.id),
		role: text("role", { enum: ["admin", "member"] })
			.notNull()
			.default("member"),
		accessRemovedAt: authTimestamp("access_removed_at"),
	},
	(t) => [
		uniqueIndex("user_player_id_unique").on(t.playerId),
		uniqueIndex("user_single_admin_unique")
			.on(t.role)
			.where(sql`${t.role} = 'admin'`),
	],
)

export const session = sqliteTable(
	"session",
	{
		id: text("id").primaryKey(),
		expiresAt: authTimestamp("expires_at").notNull(),
		token: text("token").notNull().unique(),
		createdAt: authTimestampNow("created_at"),
		updatedAt: authTimestamp("updated_at")
			.$onUpdate(() => new Date())
			.notNull(),
		ipAddress: text("ip_address"),
		userAgent: text("user_agent"),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
	},
	(t) => [index("session_userId_idx").on(t.userId)],
)

export const account = sqliteTable(
	"account",
	{
		id: text("id").primaryKey(),
		accountId: text("account_id").notNull(),
		providerId: text("provider_id").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		accessToken: text("access_token"),
		refreshToken: text("refresh_token"),
		idToken: text("id_token"),
		accessTokenExpiresAt: authTimestamp("access_token_expires_at"),
		refreshTokenExpiresAt: authTimestamp("refresh_token_expires_at"),
		scope: text("scope"),
		password: text("password"),
		createdAt: authTimestampNow("created_at"),
		updatedAt: authTimestamp("updated_at")
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(t) => [index("account_userId_idx").on(t.userId)],
)

export const verification = sqliteTable(
	"verification",
	{
		id: text("id").primaryKey(),
		identifier: text("identifier").notNull(),
		value: text("value").notNull(),
		expiresAt: authTimestamp("expires_at").notNull(),
		createdAt: authTimestampNow("created_at"),
		updatedAt: authTimestampNow("updated_at").$onUpdate(() => new Date()),
	},
	(t) => [index("verification_identifier_idx").on(t.identifier)],
)

export const passkey = sqliteTable(
	"passkey",
	{
		id: text("id").primaryKey(),
		name: text("name"),
		publicKey: text("public_key").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		credentialID: text("credential_id").notNull(),
		counter: integer("counter").notNull(),
		deviceType: text("device_type").notNull(),
		backedUp: integer("backed_up", { mode: "boolean" }).notNull(),
		transports: text("transports"),
		createdAt: authTimestamp("created_at"),
		aaguid: text("aaguid"),
	},
	(t) => [
		index("passkey_userId_idx").on(t.userId),
		index("passkey_credentialID_idx").on(t.credentialID),
	],
)

// An AI agent connected over MCP: the right to act for its user. Its tokens are
// in KV and stop working once this row is gone or expired.
export const agent = sqliteTable(
	"agent",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		clientId: text("client_id").notNull(),
		clientName: text("client_name").notNull(),
		createdAt: createdAt(),
		expiresAt: integer("expires_at").notNull(),
	},
	(t) => [index("agent_user_id_idx").on(t.userId)],
)
