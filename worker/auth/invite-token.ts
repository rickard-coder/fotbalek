import type { Env } from "../env"

type IsSetupTokenParams = { env: Env; token: string }

const sha256 = async (value: string) =>
	new Uint8Array(
		await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
	)

const toBase64Url = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replace(/=+$/, "")

export const newInviteToken = () =>
	toBase64Url(crypto.getRandomValues(new Uint8Array(32)))

export const hashInviteToken = async (token: string) =>
	toBase64Url(await sha256(token))

export const isSetupToken = async ({ env, token }: IsSetupTokenParams) => {
	if (!env.SETUP_TOKEN) return false
	return crypto.subtle.timingSafeEqual(
		await sha256(token),
		await sha256(env.SETUP_TOKEN),
	)
}
