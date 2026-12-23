import { z } from "zod"
import { idInput } from "../../services/input-bounds"
import { read, ToolRefusal } from "../agent-api"
import { defineTool } from "../define-tool"

// Recovery links come from the admin, so nobody could let the admin back in.
const ADMIN_LAST_PASSKEY =
	"This is the admin's last passkey, and nobody else can send the admin a recovery link. They have to add another passkey in the app first."
const ADMIN_NO_PASSKEY =
	"The admin has no passkey, so they could not sign in again and nobody else can send them a recovery link. They have to add a passkey in the app first."

export const accountTools = [
	defineTool({
		name: "get_me",
		title: "My account",
		description:
			"The person you act for: account id, name, player id and role (admin or member).",
		kind: "read",
		input: z.object({}),
		run: async (_, { api }) => (await read(api.me.$get())).user,
	}),
	defineTool({
		name: "create_invite",
		title: "Invite a colleague",
		description:
			"Creates a link that lets one new person join Fotbálek with an account. Works once and for 7 days. Whoever holds it can join, so create it only when asked and give it only to the person who asked. The link is shown just this once. A member can have 5 open invites at a time, the admin any number. To cancel one, use list_invites and revoke_invite. For someone who already has an account and can't sign in, use create_recovery_invite.",
		kind: "destructive",
		input: z.object({}),
		run: (_, { api }) => read(api.invites.$post()),
	}),
	defineTool({
		name: "list_invites",
		title: "Open invites",
		description:
			'Unused, unexpired invites, newest first: a member sees their own, the admin everyone\'s. Kind "join" is for a new person; "recovery" lets "targetName" back into their account. The links themselves are not stored and can\'t be shown again.',
		kind: "read",
		input: z.object({}),
		run: (_, { api }) => read(api.invites.$get()),
	}),
	defineTool({
		name: "revoke_invite",
		title: "Cancel invite",
		description:
			"Makes an open invite's link stop working, for good. Only its creator or the admin may. Returns the invites still open.",
		kind: "destructive",
		input: z.object({ inviteId: idInput.describe("Id from list_invites") }),
		run: async ({ inviteId }, { api }) => {
			await read(api.invites[":id"].$delete({ param: { id: inviteId } }))
			return { openInvites: await read(api.invites.$get()) }
		},
	}),
	defineTool({
		name: "list_passkeys",
		title: "My passkeys",
		description:
			"The passkeys this person signs in to the app with, oldest first: id, name and when each was added. A new one can only be added by the person in the app, on their own device.",
		kind: "read",
		input: z.object({}),
		run: (_, { api }) => read(api.me.passkeys.$get()),
	}),
	defineTool({
		name: "delete_passkey",
		title: "Delete passkey",
		description:
			"Deletes one of this person's own passkeys, for good; they can no longer sign in with it. The admin's last passkey can't be deleted. Passkeys often share a name, so when it is unclear which one is meant, ask. Returns the passkeys left.",
		kind: "destructive",
		input: z.object({
			passkeyId: idInput.describe("Id from list_passkeys"),
			confirmDeletingLast: z
				.boolean()
				.default(false)
				.describe(
					"Needed only for the last passkey. Set it to true only after the person was told they won't be able to sign in without a recovery link from the admin, and agreed.",
				),
		}),
		run: async ({ passkeyId, confirmDeletingLast }, { api }) => {
			const [passkeys, { user }] = await Promise.all([
				read(api.me.passkeys.$get()),
				read(api.me.$get()),
			])
			const left = passkeys.filter(({ id }) => id !== passkeyId)
			const isLast = passkeys.length === 1 && left.length === 0
			if (isLast && user?.role === "admin") {
				throw new ToolRefusal(ADMIN_LAST_PASSKEY)
			}
			if (isLast && !confirmDeletingLast) {
				throw new ToolRefusal(
					"This is the last passkey. Without it the person can't sign in again until the admin sends them a recovery link. Tell them, and only if they agree, repeat with confirmDeletingLast: true.",
				)
			}
			await read(api.me.passkeys[":id"].$delete({ param: { id: passkeyId } }))
			return { passkeys: left }
		},
	}),
	defineTool({
		name: "sign_out_devices",
		title: "Sign out all devices",
		description:
			"Signs this person out of the app in every browser and on every phone, including the one they may be using now. Connected agents, you included, stay connected; for those use disconnect_agent. They sign in again with a passkey: if list_passkeys is empty, warn them first that they would need a recovery link from the admin (for the admin it is refused then). Returns how many sessions ended.",
		kind: "destructive",
		input: z.object({}),
		run: async (_, { api }) => {
			const [passkeys, { user }] = await Promise.all([
				read(api.me.passkeys.$get()),
				read(api.me.$get()),
			])
			if (user?.role === "admin" && passkeys.length === 0) {
				throw new ToolRefusal(ADMIN_NO_PASSKEY)
			}
			return read(api.me["sign-out-devices"].$post())
		},
	}),
	defineTool({
		name: "list_connected_agents",
		title: "Connected agents",
		description:
			"The AI agents connected to this person's account, newest first: id, name and when each was connected. You are one of them.",
		kind: "read",
		input: z.object({}),
		run: (_, { api }) => read(api.agents.$get()),
	}),
	defineTool({
		name: "disconnect_agent",
		title: "Disconnect agent",
		description:
			"Ends an agent's access to this person's account at once; to come back it has to be connected and approved again. The list doesn't say which agent is you, so if the name could be yours, warn that you may disconnect yourself. Returns the agents left.",
		kind: "destructive",
		input: z.object({
			agentId: idInput.describe("Id from list_connected_agents"),
		}),
		run: async ({ agentId }, { api }) => {
			await read(api.agents[":id"].$delete({ param: { id: agentId } }))
			return { agents: await read(api.agents.$get()) }
		},
	}),
]
