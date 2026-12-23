import { expect, it } from "vitest"
import { ApiError } from "../../lib/api"
import { errorText } from "./error-text"

it("shows what the API said", () => {
	const error = new ApiError({ status: 400, message: "Žádost vypršela." })
	expect(errorText(error)).toBe("Žádost vypršela.")
})

it("puts a lost connection in Czech", () => {
	expect(errorText(new TypeError("Failed to fetch"))).toBe(
		"Nepovedlo se spojit s Fotbálkem.",
	)
})
