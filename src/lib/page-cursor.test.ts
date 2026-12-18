import { describe, expect, it } from "vitest"
import { nextCursor } from "./page-cursor"

const item = (at: number, id: string) => ({ at, id })
const params = (page: { at: number; id: string }[]) => ({
	page,
	size: 2,
	timeOf: (it: { at: number }) => it.at,
	idOf: (it: { id: string }) => it.id,
})

describe("nextCursor", () => {
	it("points at the last item's time and id on a full page", () => {
		expect(nextCursor(params([item(9, "a"), item(5, "b")]))).toEqual({
			before: 5,
			beforeId: "b",
		})
	})

	it("ends on a short page", () => {
		expect(nextCursor(params([item(9, "a")]))).toBeUndefined()
	})
})

describe("nextCursor with an entry time", () => {
	it("adds the last item's entry time between its time and id", () => {
		expect(
			nextCursor({
				page: [
					{ at: 9, createdAt: 3, id: "a" },
					{ at: 9, createdAt: 2, id: "b" },
				],
				size: 2,
				timeOf: (it) => it.at,
				createdAtOf: (it) => it.createdAt,
				idOf: (it) => it.id,
			}),
		).toEqual({ before: 9, beforeCreatedAt: 2, beforeId: "b" })
	})
})
