import { describe, expect, it } from "vitest"
import type { PlayerListItem } from "@/lib/api-types"
import { onlyOption, pickerOptions, stepActive } from "./picker-options"

const players = [
	{ id: "1", name: "Tereza" },
	{ id: "2", name: "Filip" },
] as PlayerListItem[]

describe("pickerOptions", () => {
	it("puts the add item after every match", () => {
		const options = pickerOptions({
			players,
			typed: "Fil",
			takenIds: [],
			canAddPlayer: true,
		})
		expect(options.map(({ kind }) => kind)).toEqual(["player", "add"])
	})

	it("offers no add item for an existing name or when adding is off", () => {
		expect(
			pickerOptions({
				players,
				typed: "filip",
				takenIds: [],
				canAddPlayer: true,
			}).length,
		).toBe(1)
		expect(
			pickerOptions({
				players,
				typed: "Fil",
				takenIds: [],
				canAddPlayer: false,
			}).length,
		).toBe(1)
	})

	it("marks seated players disabled", () => {
		const [first] = pickerOptions({
			players,
			typed: "",
			takenIds: ["1"],
			canAddPlayer: false,
		})
		expect(first.disabled).toBe(true)
	})
})

describe("typing, ArrowDown, Enter", () => {
	it("lands on the first match, never on the add item", () => {
		const options = pickerOptions({
			players,
			typed: "fi",
			takenIds: [],
			canAddPlayer: true,
		})
		const active = stepActive({ options, active: -1, direction: 1 })
		expect(options[active].kind).toBe("player")
	})

	it("reaches the add item only past all matches", () => {
		const options = pickerOptions({
			players,
			typed: "fi",
			takenIds: [],
			canAddPlayer: true,
		})
		const second = stepActive({ options, active: 0, direction: 1 })
		expect(options[second].kind).toBe("add")
	})

	it("ArrowUp from nothing goes to the last option", () => {
		expect(
			stepActive({
				options: [{ disabled: false }, { disabled: false }],
				active: -1,
				direction: -1,
			}),
		).toBe(1)
	})
})

describe("stepActive", () => {
	const options = [{ disabled: false }, { disabled: true }, { disabled: false }]

	it("skips disabled options and wraps around", () => {
		expect(stepActive({ options, active: 0, direction: 1 })).toBe(2)
		expect(stepActive({ options, active: 2, direction: 1 })).toBe(0)
		expect(stepActive({ options, active: 0, direction: -1 })).toBe(2)
	})

	it("starts from the top when nothing is active", () => {
		expect(stepActive({ options, active: -1, direction: 1 })).toBe(0)
	})

	it("returns -1 when everything is disabled", () => {
		expect(
			stepActive({ options: [{ disabled: true }], active: -1, direction: 1 }),
		).toBe(-1)
	})
})

describe("onlyOption", () => {
	const enter = (typed: string, takenIds: string[] = []) =>
		onlyOption({
			options: pickerOptions({ players, typed, takenIds, canAddPlayer: true }),
		})

	it("is the one player who fits, not a new one with half a name", () => {
		expect(enter("Fil")).toMatchObject({ player: { name: "Filip" } })
	})

	it("is the new name when nobody fits", () => {
		expect(enter("Eva")).toMatchObject({ kind: "add", name: "Eva" })
	})

	it("is nothing when more fit or the one who fits already plays", () => {
		expect(enter("")).toBeUndefined()
		expect(enter("Fil", ["2"])).toBeUndefined()
	})
})
