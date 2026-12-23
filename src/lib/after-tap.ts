const LONGEST_TAP_MS = 250

// Runs once the tap that is under way has landed, or shortly after when there
// is none. Changing the layout sooner would move its target away.
export const afterTap = (run: () => void) => {
	const done = () => {
		clearTimeout(timer)
		window.removeEventListener("click", done)
		run()
	}
	const timer = setTimeout(done, LONGEST_TAP_MS)
	window.addEventListener("click", done)
}
