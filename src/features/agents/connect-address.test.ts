import { expect, it } from "vitest"
import { connectAddress } from "./connect-address"

it("gives the address and the Claude Code command for this origin", () => {
	expect(connectAddress("https://fotbalek.example")).toEqual({
		url: "https://fotbalek.example/mcp",
		command:
			"claude mcp add --transport http fotbalek https://fotbalek.example/mcp",
	})
})
