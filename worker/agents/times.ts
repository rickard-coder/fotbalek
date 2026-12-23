import { z } from "zod"

// Agents read and write times as ISO 8601; the API counts milliseconds.
export const timeInput = z.iso
	.datetime({ offset: true })
	.describe("ISO 8601 with an offset, e.g. 2026-12-23T15:20:00+01:00")
	.transform((time) => Date.parse(time))

const TIME_KEY = /(^at|At)$/

export const withIsoTimes = (key: string, value: unknown) =>
	typeof value === "number" && TIME_KEY.test(key)
		? new Date(value).toISOString()
		: value
