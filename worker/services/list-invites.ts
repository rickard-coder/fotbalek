import { and, desc, eq, gt, isNull } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import type { Db } from "../db/get-db"
import { invite, player, user } from "../db/schema"
import type { Viewer } from "../domain/permissions"

type ListInvitesParams = { db: Db; viewer: Viewer }

const creator = alias(user, "creator")
const creatorPlayer = alias(player, "creator_player")
const target = alias(user, "target")
const targetPlayer = alias(player, "target_player")

// Unused, unexpired invites: every one for the admin, a member's own for a member.
export const listInvites = ({ db, viewer }: ListInvitesParams) =>
	db
		.select({
			id: invite.id,
			kind: invite.kind,
			creatorName: creatorPlayer.name,
			targetName: targetPlayer.name,
			createdAt: invite.createdAt,
			expiresAt: invite.expiresAt,
		})
		.from(invite)
		.innerJoin(creator, eq(creator.id, invite.createdBy))
		.innerJoin(creatorPlayer, eq(creatorPlayer.id, creator.playerId))
		.leftJoin(target, eq(target.id, invite.userId))
		.leftJoin(targetPlayer, eq(targetPlayer.id, target.playerId))
		.where(
			and(
				isNull(invite.usedAt),
				gt(invite.expiresAt, Date.now()),
				viewer.role === "admin" ? undefined : eq(invite.createdBy, viewer.id),
			),
		)
		.orderBy(desc(invite.createdAt))
