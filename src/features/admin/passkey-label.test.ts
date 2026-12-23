import { describe, expect, it } from "vitest"
import { passkeyLabel } from "./passkey-label"

describe("passkeyLabel", () => {
	it("counts", () => {
		expect(passkeyLabel(0)).toBe("0 passkeys")
		expect(passkeyLabel(1)).toBe("1 passkey")
		expect(passkeyLabel(2)).toBe("2 passkeys")
	})
})
