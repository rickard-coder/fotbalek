import { z } from "zod"
import { idInput } from "../../services/input-bounds"
import { read, ToolRefusal } from "../agent-api"
import { defineTool } from "../define-tool"

export const accountTools = [
	defineTool({
		name: "get_me",
		title: "Já",
		description:
			"The person you act for: account id, name, player id and role (admin or member).",
		kind: "read",
		input: z.object({}),
		run: async (_, { api }) => (await read(api.me.$get())).user,
	}),
	defineTool({
		name: "create_invite",
		title: "Pozvat kolegu",
		description:
			"Creates a link that lets one new person join Fotbálek with an account. Works once and for 7 days. Whoever holds it can join, so create it only when asked and give it only to the person who asked. The link is shown just this once. A member can have 5 open invites at a time, the admin any number. To cancel one, use list_invites and revoke_invite. For someone who already has an account and can't sign in, use create_recovery_invite.",
		kind: "write",
		input: z.object({}),
		run: (_, { api }) => read(api.invites.$post()),
	}),
	defineTool({
		name: "list_invites",
		title: "Otevřené pozvánky",
		description:
			'Unused, unexpired invites, newest first: a member sees their own, the admin everyone\'s. Kind "join" is for a new person; "recovery" lets "targetName" back into their account. The links themselves are not stored and can\'t be shown again.',
		kind: "read",
		input: z.object({}),
		run: (_, { api }) => read(api.invites.$get()),
	}),
	defineTool({
		name: "revoke_invite",
		title: "Zrušit pozvánku",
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
		title: "Moje passkeys",
		description:
			"The passkeys this person signs in to the app with, oldest first: id, name and when each was added. A new one can only be added by the person in the app, on their own device.",
		kind: "read",
		input: z.object({}),
		run: (_, { api }) => read(api.me.passkeys.$get()),
	}),
	defineTool({
		name: "delete_passkey",
		title: "Smazat passkey",
		description:
			"Deletes one of this person's own passkeys, for good; they can no longer sign in with it. Passkeys often share a name, so when it is unclear which one is meant, ask. Returns the passkeys left.",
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
			const passkeys = await read(api.me.passkeys.$get())
			const left = passkeys.filter(({ id }) => id !== passkeyId)
			if (passkeys.length === 1 && left.length === 0 && !confirmDeletingLast) {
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
		title: "Odhlásit všechna zařízení",
		description:
			"Signs this person out of the app in every browser and on every phone, including the one they may be using now. Connected agents, you included, stay connected; for those use disconnect_agent. They sign in again with a passkey: if list_passkeys is empty, warn them first that they would need a recovery link from the admin. Returns how many sessions ended.",
		kind: "destructive",
		input: z.object({}),
		run: (_, { api }) => read(api.me["sign-out-devices"].$post()),
	}),
	defineTool({
		name: "list_connected_agents",
		title: "Propojení agenti",
		description:
			"The AI agents connected to this person's account, newest first: id, name and when each was connected. You are one of them.",
		kind: "read",
		input: z.object({}),
		run: (_, { api }) => read(api.agents.$get()),
	}),
	defineTool({
		name: "disconnect_agent",
		title: "Odpojit agenta",
		description:
			"Ends an agent's access to this person's account at once; to come back it has to be connected and approved again. The list doesn't say which agent is you, so if the name could be yours, warn that you may disconnect yourself. Returns the agents left.",
		kind: "destructive",
		input: z.object({
			agentId: z.string().min(1).describe("Id from list_connected_agents"),
		}),
		run: async ({ agentId }, { api }) => {
			const agents = await read(api.agents.$get())
			const left = agents.filter(({ id }) => id !== agentId)
			// The API answers an unknown id with ok, which would read as a success.
			if (left.length === agents.length) {
				throw new ToolRefusal(
					`No connected agent has the id "${agentId}". See list_connected_agents.`,
				)
			}
			await read(api.agents[":id"].$delete({ param: { id: agentId } }))
			return { agents: left }
		},
	}),
]
