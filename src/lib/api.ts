import { hc } from "hono/client"
import type { AppType } from "../../worker/index"

export const api = hc<AppType>("/")

export class ApiError extends Error {
	status: number

	constructor({ status, message }: { status: number; message: string }) {
		super(message)
		this.status = status
	}
}

type FailedResponse = { status: number; json(): Promise<unknown> }

export const failure = async (response: FailedResponse) => {
	const body = (await response.json().catch(() => null)) as {
		message?: string
	} | null
	return new ApiError({
		status: response.status,
		message: body?.message ?? "Něco se pokazilo.",
	})
}
