type LeadLineParams = { scoreBlue: number; scoreOrange: number }

const GOAL = 10

const goals = (count: number) =>
	count === 1 ? "gól" : count < 5 ? "góly" : "gólů"

export const leadLine = ({ scoreBlue, scoreOrange }: LeadLineParams) => {
	const gap = Math.abs(scoreBlue - scoreOrange)
	const lead =
		gap === 0
			? "Vyrovnáno"
			: `Vedou ${scoreBlue > scoreOrange ? "Modří" : "Oranžoví"} o ${gap}`
	const blueLeft = GOAL - scoreBlue
	const orangeLeft = GOAL - scoreOrange
	return {
		lead,
		remaining: `Do konce: Modrým ${blueLeft} ${goals(blueLeft)}, Oranžovým ${orangeLeft} ${goals(orangeLeft)}`,
	}
}
