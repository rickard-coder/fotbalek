type OpenInvite = {
	kind: "join" | "recovery"
	creatorName: string
	targetName: string | null
	createdAt: number
	expiresAt: number
}

type InviteLinesParams = { invite: OpenInvite; showCreator: boolean }

const when = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Europe/Prague",
	day: "numeric",
	month: "short",
	hour: "2-digit",
	minute: "2-digit",
})

// The link itself is never stored, so a join invite is known by when it was made.
export const inviteLines = ({ invite, showCreator }: InviteLinesParams) => {
	const until = when.format(invite.expiresAt)
	return {
		title:
			invite.kind === "recovery"
				? `Recovery link: ${invite.targetName ?? "?"}`
				: `Invite from ${when.format(invite.createdAt)}`,
		detail: showCreator
			? `By ${invite.creatorName} · valid until ${until}`
			: `Valid until ${until}`,
	}
}
