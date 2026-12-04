import { describe, expect, it } from "vitest"
import type { PlayerListItem } from "@/lib/api-types"
import { pickerOptions, stepActive } from "./picker-options"

const players = [
	{ id: "1", name: "Tereza" },
	{ id: "2", name: "Filip" },
] as PlayerListItem[]

describe("pickerOptions", () => {
	it("offers adding a new name first when nobody matches exactly", () => {
		const options = pickerOptions({
			players,
			typed: "Fil",
			takenIds: [],
			canAddPlayer: true,
		})
		expect(options.map(({ kind }) => kind)).toEqual(["add", "player"])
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
