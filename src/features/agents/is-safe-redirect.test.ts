import { describe, expect, it } from "vitest"
import { isSafeRedirect } from "./is-safe-redirect"

describe("isSafeRedirect", () => {
	it.each([
		"https://claude.ai/api/mcp/auth_callback?code=a",
		"http://localhost:9999/callback?code=a",
		"cursor://anysphere.cursor-mcp/oauth/callback?code=a",
		"com.example.app:/callback?code=a",
	])("lets %s through", (url) => {
		expect(isSafeRedirect(url)).toBe(true)
	})

	it.each([
		"javascript:alert(1)",
		"JavaScript:alert(1)",
		" java\nscript:alert(1)",
		"data:text/html,<script>alert(1)</script>",
		"vbscript:msgbox",
		"blob:https://claude.ai/1",
		"file:///etc/passwd",
		"view-source:https://claude.ai",
		"about:blank",
		"/callback",
		"",
	])("refuses %j", (url) => {
		expect(isSafeRedirect(url)).toBe(false)
	})
})
