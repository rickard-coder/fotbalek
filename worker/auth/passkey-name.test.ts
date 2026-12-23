import { describe, expect, it } from "vitest"
import { passkeyName } from "./passkey-name"

const IPHONE =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)"
const MAC =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko)"
const WINDOWS =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)"
const ANDROID =
	"Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)"

describe("passkeyName", () => {
	it.each([
		["Safari on iPhone", `${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`],
		["Chrome on iPhone", `${IPHONE} CriOS/143.0 Mobile/15E148 Safari/604.1`],
		["Chrome on Mac", `${MAC} Chrome/143.0.0.0 Safari/537.36`],
		["Edge on Windows", `${WINDOWS} Chrome/143.0 Safari/537.36 Edg/143.0`],
		["Chrome on Android", `${ANDROID} Chrome/143.0.0.0 Mobile Safari/537.36`],
		[
			"Samsung Internet on Android",
			`${ANDROID} SamsungBrowser/29.0 Chrome/136.0 Mobile Safari/537.36`,
		],
		[
			"Firefox on Linux",
			"Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0",
		],
	])("is %s", (name, userAgent) => {
		expect(passkeyName(userAgent)).toBe(name)
	})

	it("names what it can tell", () => {
		expect(passkeyName("Mozilla/5.0 (Macintosh)")).toBe("Mac")
		expect(passkeyName("curl/8.7.1")).toBe("Passkey")
		expect(passkeyName("")).toBe("Passkey")
	})
})
