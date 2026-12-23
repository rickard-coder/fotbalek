const SIGN_IN_AGAIN = "Sign in again first."
const ALREADY_ADDED = "You already added this passkey."
const NOT_VERIFIED = "Couldn't verify the passkey."
const SERVER_ERROR =
	"The server isn't working right now. Try again in a moment."

const MESSAGES: Partial<Record<string, string>> = {
	SESSION_NOT_FRESH: SIGN_IN_AGAIN,
	SESSION_EXPIRED: SIGN_IN_AGAIN,
	UNAUTHORIZED: "Sign in to do this.",
	SESSION_REQUIRED: "Sign in to do this.",
	ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED: ALREADY_ADDED,
	PREVIOUSLY_REGISTERED: ALREADY_ADDED,
	CHALLENGE_NOT_FOUND: "That took too long. Try again.",
	FAILED_TO_VERIFY_REGISTRATION: NOT_VERIFIED,
	AUTHENTICATION_FAILED: NOT_VERIFIED,
	PASSKEY_NOT_FOUND:
		"Fotbálek doesn't know this passkey. Ask a colleague for an invite.",
	// The passkey client's own, although it says 500.
	UNKNOWN_ERROR: "Couldn't add the passkey. Try again.",
}

export type AuthError = { code?: string; status: number; message?: string }

type AuthErrorMessageParams = AuthError & { fallback: string }

export const authErrorMessage = ({
	code,
	status,
	message,
	fallback,
}: AuthErrorMessageParams) => {
	const known = code === undefined ? undefined : MESSAGES[code]
	if (known) return known
	if (status >= 500) return SERVER_ERROR
	return status === 429 && message ? message : fallback
}
