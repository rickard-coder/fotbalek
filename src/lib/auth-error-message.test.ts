import { describe, expect, it } from "vitest"
import { authErrorMessage } from "./auth-error-message"

describe("authErrorMessage", () => {
	it("says a passkey that is already added in Czech", () => {
		expect(
			authErrorMessage({
				code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED",
				fallback: "Passkey se nepřidal.",
			}),
		).toBe("Tenhle passkey už máš přidaný.")
	})

	it("says a session that is not fresh in Czech", () => {
		expect(
			authErrorMessage({
				code: "SESSION_NOT_FRESH",
				fallback: "Passkey se nepřidal.",
			}),
		).toBe("Přihlas se prosím znovu a zkus to ještě jednou.")
	})

	it("falls back for a code it does not know or no code at all", () => {
		expect(
			authErrorMessage({ code: "SOMETHING_NEW", fallback: "Nepovedlo se." }),
		).toBe("Nepovedlo se.")
		expect(authErrorMessage({ fallback: "Nepovedlo se." })).toBe(
			"Nepovedlo se.",
		)
	})
})
