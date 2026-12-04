import { plural } from "@/lib/plural"

export const winStreakLabel = (form: ("V" | "P")[]) => {
	let streak = 0
	for (
		let index = form.length - 1;
		index >= 0 && form[index] === "V";
		index--
	) {
		streak++
	}
	if (streak < 2) return null
	const noun = plural({
		count: streak,
		one: "výhra",
		few: "výhry",
		many: "výher",
	})
	return `série ${streak} ${noun}`
}
