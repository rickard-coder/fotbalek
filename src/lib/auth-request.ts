import { ApiError, NO_CONNECTION } from "./api"
import { type AuthError, authErrorMessage } from "./auth-error-message"

// What the browser reports when a passkey prompt was closed, or ran out of time.
const PROMPT_CLOSED = [
	"ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
	"ERROR_CEREMONY_ABORTED",
]

type AuthRequestParams<Data> = {
	call: Promise<{ data: Data | null; error: AuthError | null }>
	fallback: string
}

// better-auth answers a refusal as a value and a lost connection as the
// browser's own error. Here both are thrown with a message to show; a closed
// passkey prompt is neither and answers null.
export const authRequest = async <Data>({
	call,
	fallback,
}: AuthRequestParams<Data>) => {
	const { data, error } = await call.catch(() => {
		throw new ApiError({ status: 0, message: NO_CONNECTION })
	})
	if (!error) return data
	if (PROMPT_CLOSED.includes(error.code ?? "")) return null
	throw new ApiError({
		status: error.status,
		message: authErrorMessage({ ...error, fallback }),
	})
}
