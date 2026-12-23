import { useRef } from "react"

// A menu is gone by the time the dialog it opened closes, its button is not.
const lasting = (element: Element | null) => {
	const menu = element?.closest("[role=menu]")
	const trigger = document.getElementById(
		menu?.getAttribute("aria-labelledby") ?? "",
	)
	return trigger ?? element
}

// Radix gives the focus back to a dialog's own trigger only. Ours are opened
// from state, so closing one would drop the keyboard at the top of the page.
export const useReturnFocus = () => {
	const opener = useRef<Element | null>(null)

	return {
		onOpenAutoFocus: () => {
			opener.current = lasting(document.activeElement)
		},
		onCloseAutoFocus: (event: Event) => {
			event.preventDefault()
			if (opener.current instanceof HTMLElement) opener.current.focus()
		},
	}
}
