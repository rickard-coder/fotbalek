import { plural } from "../../lib/plural"

export const passkeyLabel = (count: number) =>
	`${count} ${plural({ count, one: "passkey", other: "passkeys" })}`
