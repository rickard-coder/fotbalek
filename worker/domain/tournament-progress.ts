import type { entrant, match, tournament } from "../db/schema"
import { type BracketMatch, bracketSeeds, deriveBracket } from "./bracket"
import { pairings } from "./round-robin"
import { standings } from "./standings"

type Format = (typeof tournament.$inferSelect)["format"]

type ProgressEntrant = Pick<
	typeof entrant.$inferSelect,
	"id" | "seed" | "removedAt" | "withdrawnAt"
> & { label: string }

export type ProgressMatch = Pick<
	typeof match.$inferSelect,
	| "id"
	| "status"
	| "stage"
	| "bracketRound"
	| "bracketSlot"
	| "blueEntrantId"
	| "orangeEntrantId"
	| "scoreBlue"
	| "scoreOrange"
>

type Result<Match extends ProgressMatch> = Match & {
	blueEntrantId: string
	orangeEntrantId: string
}

export type Pairing = {
	stage: "group" | "bracket"
	round: number | null
	slot: number | null
	blueEntrantId: string
	orangeEntrantId: string
	inProgress: boolean
}

type TournamentProgressParams<Match extends ProgressMatch> = {
	format: Format
	bracketOrder: string[] | null
	entrants: ProgressEntrant[]
	matches: Match[]
}

type Sides = { blueEntrantId: string | null; orangeEntrantId: string | null }
type Place = { bracketRound: number | null; bracketSlot: number | null }

const pairKey = ({ blueEntrantId, orangeEntrantId }: Sides) =>
	[blueEntrantId, orangeEntrantId].toSorted().join(":")

const slotKey = ({ bracketRound, bracketSlot }: Place) =>
	`${bracketRound}:${bracketSlot}`

const isResult = <Match extends ProgressMatch>(
	played: Match,
): played is Result<Match> =>
	played.status === "finished" &&
	played.blueEntrantId !== null &&
	played.orangeEntrantId !== null

const bracketMatchOf = (played: Result<ProgressMatch>) =>
	played.stage === "bracket" &&
	played.bracketRound !== null &&
	played.bracketSlot !== null
		? [
				{
					...played,
					round: played.bracketRound,
					slot: played.bracketSlot,
				} satisfies BracketMatch,
			]
		: []

export const tournamentProgress = <Match extends ProgressMatch>({
	format,
	bracketOrder,
	entrants,
	matches,
}: TournamentProgressParams<Match>) => {
	const active = entrants.filter((listed) => listed.removedAt === null)
	const results = matches.filter(isResult)
	const unfinished = matches.filter((played) => played.status !== "finished")
	const groupResults = results.filter((played) => played.stage === "group")
	const playedPairs = new Set(groupResults.map(pairKey))
	const groupPairings =
		format === "knockout"
			? []
			: pairings({ entrantIds: active.map(({ id }) => id) })
	const groupLeft = groupPairings
		.map(([blueEntrantId, orangeEntrantId]) => ({
			blueEntrantId,
			orangeEntrantId,
		}))
		.filter((pair) => !playedPairs.has(pairKey(pair)))
	const groupComplete = groupLeft.length === 0
	const groupStandings =
		format === "knockout"
			? []
			: standings({
					entrants: active.map(({ id, label }) => ({ id, name: label })),
					matches: groupResults,
				})
	const seeds = bracketSeeds({
		format,
		entrants: active,
		groupStandings,
		bracketOrder,
	})
	const bracket = deriveBracket({
		seeds,
		matches: results.flatMap(bracketMatchOf),
		withdrawn: new Set(
			entrants
				.filter((listed) => listed.withdrawnAt !== null)
				.map(({ id }) => id),
		),
	})
	const bracketStarted = matches.some((played) => played.stage === "bracket")
	const bracketOpen =
		format === "knockout" ||
		(format === "group_knockout" && (groupComplete || bracketStarted))
	const busyPairs = new Set(
		unfinished.filter((live) => live.stage === "group").map(pairKey),
	)
	const busySlots = new Set(
		unfinished.filter((live) => live.stage === "bracket").map(slotKey),
	)
	const pending: Pairing[] = [
		...groupLeft.map((pair) => ({
			stage: "group" as const,
			round: null,
			slot: null,
			...pair,
			inProgress: busyPairs.has(pairKey(pair)),
		})),
		...(bracketOpen ? bracket : []).flatMap(
			({ round, slot, a, b, winner, walkover }) =>
				a !== null && b !== null && winner === null && !walkover
					? [
							{
								stage: "bracket" as const,
								round,
								slot,
								blueEntrantId: a,
								orangeEntrantId: b,
								inProgress: busySlots.has(
									slotKey({ bracketRound: round, bracketSlot: slot }),
								),
							},
						]
					: [],
		),
	]
	return {
		standings: groupStandings,
		groupProgress: {
			played: groupPairings.length - groupLeft.length,
			total: groupPairings.length,
		},
		groupComplete,
		seeds,
		bracket,
		results,
		pending,
		bracketStarted,
		finished:
			format === "round_robin"
				? groupPairings.length > 0 && groupComplete
				: (bracket.at(-1)?.winner ?? null) !== null,
	}
}
