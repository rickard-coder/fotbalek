// Applies the saved theme, or the system one, before the first paint.
// index.html loads it as a plain blocking script; the CSP allows no inline script.
;(() => {
	const stored = localStorage.getItem("theme")
	const dark =
		stored === "dark" ||
		(stored !== "light" && matchMedia("(prefers-color-scheme: dark)").matches)
	document.documentElement.classList.toggle("dark", dark)
	document
		.querySelector('meta[name="theme-color"]')
		.setAttribute("content", dark ? "#09090b" : "#ffffff")
})()
