import { describe, expect, it } from "vitest"
import { passkeyLabel } from "./passkey-label"

describe("passkeyLabel", () => {
	it("inflects for Czech", () => {
		expect(passkeyLabel(0)).toBe("0 passkeyů")
		expect(passkeyLabel(1)).toBe("1 passkey")
		expect(passkeyLabel(2)).toBe("2 passkeye")
		expect(passkeyLabel(4)).toBe("4 passkeye")
		expect(passkeyLabel(5)).toBe("5 passkeyů")
	})
})
