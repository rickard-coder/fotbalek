const DEVICES: [string, RegExp][] = [
	["iPhone", /iPhone/],
	["iPad", /iPad/],
	["Android", /Android/],
	["Chromebook", /CrOS/],
	["Windows", /Windows/],
	["Mac", /Macintosh/],
	["Linux", /Linux/],
]

// Browsers also carry the names of those they are built on, so the order matters.
const BROWSERS: [string, RegExp][] = [
	["Edge", /Edg/],
	["Opera", /OPR|OPT/],
	["Samsung Internet", /SamsungBrowser/],
	["Firefox", /Firefox|FxiOS/],
	["Chrome", /Chrome|CriOS/],
	["Safari", /Safari/],
]

type NameInParams = { names: [string, RegExp][]; userAgent: string }

const nameIn = ({ names, userAgent }: NameInParams) =>
	names.find(([, pattern]) => pattern.test(userAgent))?.[0]

// What people tell their passkeys apart by: where each one was added.
export const passkeyName = (userAgent: string) => {
	const device = nameIn({ names: DEVICES, userAgent })
	const browser = nameIn({ names: BROWSERS, userAgent })
	if (browser && device) return `${browser} on ${device}`
	return browser ?? device ?? "Passkey"
}
