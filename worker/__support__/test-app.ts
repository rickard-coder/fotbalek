import { applyD1Migrations } from "cloudflare:test"
import { env, exports } from "cloudflare:workers"

type ApiRequestParams = {
	path: string
	method?: string
	cookie?: string
	body?: unknown
}

type RedeemParams = {
	token: string
	playerId?: string
	newPlayerName?: string
}

type SignInMemberParams = { adminCookie: string; name: string }

type RedeemedUser = { user: { id: string; playerId: string } }

export const applyTestMigrations = () =>
	applyD1Migrations(env.DB, env.TEST_MIGRATIONS)

export const apiRequest = ({
	path,
	method = "GET",
	cookie,
	body,
}: ApiRequestParams) => {
	const headers = new Headers({ origin: new URL(env.APP_URL).origin })
	if (cookie) headers.set("cookie", cookie)
	if (body !== undefined) headers.set("content-type", "application/json")
	return exports.default.fetch(new URL(path, env.APP_URL), {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body),
	})
}

export const redeem = (params: RedeemParams) =>
	apiRequest({ path: "/api/auth/invite/redeem", method: "POST", body: params })

export const inviteTokenOf = (url: string) =>
	new URL(url).pathname.split("/")[2]!

export const sessionCookieOf = (response: Response) => {
	const cookie = response.headers
		.getSetCookie()
		.find((header) => header.startsWith("better-auth.session_token="))
	if (!cookie) throw new Error(`No session cookie (HTTP ${response.status})`)
	return cookie.split(";")[0]!
}

const signedIn = async (response: Response) => {
	if (!response.ok) throw new Error(await response.text())
	const { user } = await response.json<RedeemedUser>()
	return { cookie: sessionCookieOf(response), user }
}

export const signInAdmin = async () => {
	const { cookie, user } = await signedIn(
		await redeem({ token: env.SETUP_TOKEN, newPlayerName: "Admin" }),
	)
	return { cookie, userId: user.id }
}

export const signInMember = async ({
	adminCookie,
	name,
}: SignInMemberParams) => {
	const invited = await apiRequest({
		path: "/api/invites",
		method: "POST",
		cookie: adminCookie,
	})
	const { url } = await invited.json<{ url: string }>()
	const { cookie, user } = await signedIn(
		await redeem({ token: inviteTokenOf(url), newPlayerName: name }),
	)
	return { cookie, userId: user.id, playerId: user.playerId }
}
