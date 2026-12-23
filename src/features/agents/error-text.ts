import { ApiError } from "../../lib/api"

// The browser's own network errors are in English.
export const errorText = (error: Error) =>
	error instanceof ApiError ? error.message : "Nepovedlo se spojit s Fotbálkem."
