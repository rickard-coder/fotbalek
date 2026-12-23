import { hc } from "hono/client"
import type { AppType } from "../../worker/index"

export class ApiError extends Error {
	status: number

	constructor({ status, message }: { status: number; message: string }) {
		super(message)
		this.status = status
	}
}

// The server's own no, which asking again would not change.
export const isRefusal = (error: unknown) =>
	error instanceof ApiError && error.status >= 400 && error.status < 500

export const NO_CONNECTION = "No connection. Check your internet and try again."

// A request that never got an answer; the browser's own message is in English.
const reach: typeof fetch = async (...request) => {
	try {
		return await fetch(...request)
	} catch (error) {
		if (error instanceof DOMException && error.name === "AbortError") {
			throw error
		}
		throw new ApiError({ status: 0, message: NO_CONNECTION })
	}
}

export const api = hc<AppType>("/", { fetch: reach })

type FailedResponse = { status: number; json(): Promise<unknown> }

export const failure = async (response: FailedResponse) => {
	const body = (await response.json().catch(() => null)) as {
		message?: string
	} | null
	return new ApiError({
		status: response.status,
		message: body?.message ?? "Something went wrong.",
	})
}
