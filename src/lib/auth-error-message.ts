const SIGN_IN_AGAIN = "Přihlas se prosím znovu a zkus to ještě jednou."
const ALREADY_ADDED = "Tenhle passkey už máš přidaný."
const CANCELLED = "Přidání passkey bylo zrušeno."
const NOT_VERIFIED = "Passkey se nepodařilo ověřit."

const MESSAGES: Partial<Record<string, string>> = {
	SESSION_NOT_FRESH: SIGN_IN_AGAIN,
	SESSION_EXPIRED: SIGN_IN_AGAIN,
	UNAUTHORIZED: "Pro tuhle akci se přihlas.",
	SESSION_REQUIRED: "Pro tuhle akci se přihlas.",
	ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED: ALREADY_ADDED,
	PREVIOUSLY_REGISTERED: ALREADY_ADDED,
	ERROR_CEREMONY_ABORTED: CANCELLED,
	REGISTRATION_CANCELLED: CANCELLED,
	AUTH_CANCELLED: CANCELLED,
	CHALLENGE_NOT_FOUND: "Vypršel čas na ověření. Zkus to znovu.",
	FAILED_TO_VERIFY_REGISTRATION: NOT_VERIFIED,
	AUTHENTICATION_FAILED: NOT_VERIFIED,
	PASSKEY_NOT_FOUND: "Tenhle passkey neznáme.",
}

type AuthErrorMessageParams = { code?: string; fallback: string }

export const authErrorMessage = ({ code, fallback }: AuthErrorMessageParams) =>
	(code === undefined ? undefined : MESSAGES[code]) ?? fallback
