import { useEffect, useState } from "react"
import { REOPEN_MS, reopenOpen } from "../../../worker/domain/reopen-window"

type UseReopenWindowParams = { finishedAt: number | null }

// Whether the winning goal can still be taken back; turns false once the window closes.
export const useReopenWindow = ({ finishedAt }: UseReopenWindowParams) => {
	const [now, setNow] = useState(Date.now)

	useEffect(() => {
		if (finishedAt === null) return
		const left = finishedAt + REOPEN_MS - Date.now()
		if (left <= 0) {
			setNow(Date.now())
			return
		}
		const timer = setTimeout(() => setNow(Date.now()), left)
		return () => clearTimeout(timer)
	}, [finishedAt])

	return finishedAt !== null && reopenOpen({ finishedAt, now })
}
