import { useState } from "react"

type TabStateParams<Value extends string> = {
	key: string
	parse: (stored: string | null) => Value
}

// A pick that survives Back and a reload, for as long as the browser tab is open.
export const useTabState = <Value extends string>({
	key,
	parse,
}: TabStateParams<Value>) => {
	const [value, setValue] = useState(() => parse(sessionStorage.getItem(key)))
	const keep = (next: Value) => {
		sessionStorage.setItem(key, next)
		setValue(next)
	}
	return [value, keep] as const
}

// The stored pick if it is still one of the choices, otherwise the first choice.
export const oneOf =
	<Value extends string>(choices: readonly [Value, ...Value[]]) =>
	(stored: string | null): Value =>
		choices.find((choice) => choice === stored) ?? choices[0]
