// Schemes that run or show content in the browser instead of going back to an
// app. Anything else may be a native agent's own scheme.
const UNSAFE = new Set([
	"javascript:",
	"data:",
	"vbscript:",
	"blob:",
	"filesystem:",
	"file:",
	"about:",
	"view-source:",
])

export const isSafeRedirect = (url: string) => {
	const parsed = URL.parse(url)
	return parsed !== null && !UNSAFE.has(parsed.protocol)
}
