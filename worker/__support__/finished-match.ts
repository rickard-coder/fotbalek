import type { FinishedMatch } from "../domain/elo"

type FinishedMatchParams = Pick<
	FinishedMatch,
	"id" | "playedAt" | "blue" | "orange"
> &
	Partial<
		Pick<
			FinishedMatch,
			"createdAt" | "scoreBlue" | "scoreOrange" | "durationMs"
		>
	>

export const finishedMatch = ({
	id,
	playedAt,
	createdAt = playedAt,
	blue,
	orange,
	scoreBlue = 10,
	scoreOrange = 5,
	durationMs = null,
}: FinishedMatchParams) =>
	({
		id,
		playedAt,
		createdAt,
		mode:
			blue.length !== orange.length ? "2v1" : blue.length === 2 ? "2v2" : "1v1",
		blue,
		orange,
		scoreBlue,
		scoreOrange,
		durationMs,
	}) satisfies FinishedMatch
