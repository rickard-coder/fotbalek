type OpenInvite = {
	kind: "join" | "recovery"
	creatorName: string
	targetName: string | null
	createdAt: number
	expiresAt: number
}

type InviteLinesParams = { invite: OpenInvite; showCreator: boolean }

const when = new Intl.DateTimeFormat("cs-CZ", {
	timeZone: "Europe/Prague",
	day: "numeric",
	month: "numeric",
	hour: "2-digit",
	minute: "2-digit",
})

// The link itself is never stored, so a join invite is known by when it was made.
export const inviteLines = ({ invite, showCreator }: InviteLinesParams) => {
	const until = when.format(invite.expiresAt)
	return {
		title:
			invite.kind === "recovery"
				? `Obnova účtu: ${invite.targetName ?? "?"}`
				: `Pozvánka z ${when.format(invite.createdAt)}`,
		detail: showCreator
			? `Od: ${invite.creatorName} · platí do ${until}`
			: `Platí do ${until}`,
	}
}
