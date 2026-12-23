export const connectAddress = (origin: string) => {
	const url = `${origin}/mcp`
	return { url, command: `claude mcp add --transport http fotbalek ${url}` }
}
