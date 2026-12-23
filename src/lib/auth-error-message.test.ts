import { describe, expect, it } from "vitest"
import { authErrorMessage } from "./auth-error-message"

const fallback = "Couldn't sign in. Try again."

describe("authErrorMessage", () => {
	it("says what a known code means", () => {
		expect(
			authErrorMessage({
				code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED",
				status: 400,
				fallback,
			}),
		).toBe("You already added this passkey.")
	})

	it("mentions the invite only for a passkey nobody has here", () => {
		expect(
			authErrorMessage({ code: "PASSKEY_NOT_FOUND", status: 401, fallback }),
		).toContain("invite")
		expect(
			authErrorMessage({
				code: "AUTHENTICATION_FAILED",
				status: 400,
				fallback,
			}),
		).not.toContain("invite")
	})

	it("tells a broken server from a refusal", () => {
		expect(authErrorMessage({ status: 500, fallback })).toBe(
			"The server isn't working right now. Try again in a moment.",
		)
	})

	it("passes on the limit's own message", () => {
		expect(
			authErrorMessage({ status: 429, message: "Too many.", fallback }),
		).toBe("Too many.")
	})

	it("falls back for a code it does not know or no code at all", () => {
		expect(
			authErrorMessage({
				code: "SOMETHING_NEW",
				status: 400,
				message: "Internal wording",
				fallback,
			}),
		).toBe(fallback)
		expect(authErrorMessage({ status: 400, fallback })).toBe(fallback)
	})
})
