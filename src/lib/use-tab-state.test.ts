import { expect, it } from "vitest"
import { oneOf } from "./use-tab-state"

const parse = oneOf(["total", "month"])

it("keeps a stored choice", () => {
	expect(parse("month")).toBe("month")
})

it("starts with the first choice when nothing usable is stored", () => {
	expect(parse(null)).toBe("total")
	expect(parse("gone")).toBe("total")
})
