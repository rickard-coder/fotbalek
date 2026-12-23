import { useState } from "react"
import type { TournamentDetail } from "@/lib/api-types"
import { cn } from "@/lib/utils"
import { roundsOf, shortSlotName, slotName } from "./bracket-rounds"
import { seedsOfBracket, swapSeeds } from "./bracket-seeds"

type Slot = TournamentDetail["bracket"][number]

type BracketViewProps = {
	bracket: TournamentDetail["bracket"]
	entrants: TournamentDetail["entrants"]
	editable: boolean
	onReorder: (entrantIds: string[]) => void
}

export const BracketView = ({
	bracket,
	entrants,
	editable,
	onReorder,
}: BracketViewProps) => {
	const [picked, setPicked] = useState<string | null>(null)
	const rounds = roundsOf({ bracket })
	const labels = new Map(entrants.map(({ id, label }) => [id, label]))
	const seeds = seedsOfBracket({ firstRound: rounds[0]?.slots ?? [] })

	if (rounds.length === 0) {
		return <p className="text-sm text-muted-foreground">No bracket yet.</p>
	}

	const choose = (entrantId: string) => {
		if (picked === null) return setPicked(entrantId)
		if (picked !== entrantId) {
			onReorder(swapSeeds({ seeds, first: picked, second: entrantId }))
		}
		setPicked(null)
	}

	// A first-round slot with one entrant, who goes through without a match.
	const byeOf = (slot: Slot) =>
		slot.round === 1 && (slot.a === null) !== (slot.b === null)
			? (slot.a ?? slot.b)
			: null

	const nameOf = (slot: Slot, side: "a" | "b") => {
		const id = slot[side]
		if (id)
			return {
				id,
				text: labels.get(id) ?? "?",
				seed: slot.round === 1 ? seeds.indexOf(id) + 1 : 0,
			}
		if (slot.round === 1) return { id: null, text: "bye", seed: 0 }
		const previous = rounds[slot.round - 2]
		const feeder = slot.slot * 2 + (side === "a" ? 0 : 1)
		return {
			id: null,
			text: `Winner of ${shortSlotName({ round: slot.round - 1, rounds: rounds.length, slot: feeder, slotCount: previous.slots.length })}`,
			seed: 0,
		}
	}

	return (
		<div className="flex flex-col gap-2">
			<div className="-mx-1 overflow-x-auto px-1 pb-1">
				<div className="flex gap-5">
					{rounds.map(({ round, slots }) => (
						<div
							key={round}
							className="flex max-w-72 min-w-48 flex-1 flex-col justify-around gap-4 lg:min-w-40"
						>
							{slots.map((slot) => {
								const bye = byeOf(slot)
								if (bye !== null) {
									const className = cn(
										"flex w-full items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1.5 text-left text-sm",
										bye === picked && "bg-muted",
									)
									const content = (
										<>
											<span className="font-mono text-muted-foreground">
												{seeds.indexOf(bye) + 1}
											</span>
											<span
												className="min-w-0 truncate font-medium"
												title={labels.get(bye)}
											>
												{labels.get(bye) ?? "?"}
											</span>
											<span className="shrink-0 text-xs text-muted-foreground">
												· bye
											</span>
										</>
									)
									return editable ? (
										<button
											key={slot.slot}
											type="button"
											aria-pressed={bye === picked}
											className={className}
											onClick={() => choose(bye)}
										>
											{content}
										</button>
									) : (
										<div key={slot.slot} className={className}>
											{content}
										</div>
									)
								}
								return (
									<div key={slot.slot} className="flex flex-col gap-1">
										<span className="text-[11px] font-medium text-muted-foreground uppercase">
											{slotName({
												round,
												rounds: rounds.length,
												slot: slot.slot,
												slotCount: slots.length,
											})}
										</span>
										<div
											className={cn(
												"rounded-lg border",
												round === rounds.length && "border-primary",
											)}
										>
											{(["a", "b"] as const).map((side) => {
												const entry = nameOf(slot, side)
												const won =
													entry.id !== null && slot.winner === entry.id
												const score = side === "a" ? slot.scoreA : slot.scoreB
												const content = (
													<>
														{entry.seed > 0 && (
															<span className="font-mono text-muted-foreground">
																{entry.seed}
															</span>
														)}
														<span
															className={cn(
																"min-w-0 truncate",
																entry.id === null
																	? "text-muted-foreground"
																	: won
																		? "font-semibold"
																		: "font-medium",
															)}
														>
															{entry.text}
														</span>
														{score !== null && (
															<span
																className={cn(
																	"ml-auto font-mono",
																	won && "font-semibold",
																)}
															>
																{score}
															</span>
														)}
													</>
												)
												const className = cn(
													"flex w-full items-center gap-2 px-2.5 py-2 text-left",
													side === "b" && "border-t border-muted",
													entry.id !== null &&
														entry.id === picked &&
														"bg-muted",
												)
												return editable && round === 1 && entry.id ? (
													<button
														key={side}
														type="button"
														aria-pressed={entry.id === picked}
														className={className}
														onClick={() => choose(entry.id)}
													>
														{content}
													</button>
												) : (
													<div key={side} className={className}>
														{content}
													</div>
												)
											})}
										</div>
										{slot.walkover && (
											<span className="text-[11px] text-muted-foreground">
												walkover
											</span>
										)}
									</div>
								)
							})}
						</div>
					))}
				</div>
			</div>
			{editable && (
				<p className="text-xs text-muted-foreground">
					Tap two players in the first round to swap them.
				</p>
			)}
		</div>
	)
}
