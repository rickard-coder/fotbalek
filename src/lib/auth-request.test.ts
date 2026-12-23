import { describe, expect, it } from "vitest"
import { NO_CONNECTION } from "./api"
import { authRequest } from "./auth-request"

const fallback = "Couldn't sign in. Try again."

describe("authRequest", () => {
	it("answers the data", async () => {
		const call = Promise.resolve({ data: { ok: true }, error: null })

		expect(await authRequest({ call, fallback })).toEqual({ ok: true })
	})

	it("answers null when the person closed the passkey prompt", async () => {
		const call = Promise.resolve({
			data: null,
			error: { code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", status: 400 },
		})

		expect(await authRequest({ call, fallback })).toBeNull()
	})

	it("throws a refusal as an error to show", async () => {
		const call = Promise.resolve({
			data: null,
			error: { code: "SOMETHING_NEW", status: 401 },
		})

		await expect(authRequest({ call, fallback })).rejects.toMatchObject({
			status: 401,
			message: fallback,
		})
	})

	it("names a lost connection", async () => {
		const call = Promise.reject(new TypeError("Failed to fetch"))

		await expect(authRequest({ call, fallback })).rejects.toMatchObject({
			status: 0,
			message: NO_CONNECTION,
		})
	})
})
