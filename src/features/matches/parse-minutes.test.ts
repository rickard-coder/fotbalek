import { expect, it } from "vitest"
import { parseMinutes } from "./parse-minutes"

it("reads whole minutes, and an empty field as no length", () => {
	expect(parseMinutes("14")).toEqual({ ok: true, minutes: 14 })
	expect(parseMinutes("180")).toEqual({ ok: true, minutes: 180 })
	expect(parseMinutes(" ")).toEqual({ ok: true, minutes: null })
})

it("refuses what would be dropped or cut otherwise", () => {
	for (const typed of ["0", "-5", "1.5", "181", "1e2"]) {
		expect(parseMinutes(typed)).toEqual({ ok: false, minutes: null })
	}
})
