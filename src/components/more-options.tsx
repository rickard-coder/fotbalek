import { ChevronDown } from "lucide-react"
import { type ReactNode, useId } from "react"
import { cn } from "@/lib/utils"

type MoreOptionsProps = {
	// What is filled in, shown under the heading, e.g. "Dnes 13:20 · bez délky".
	summary: string
	open: boolean
	onOpenChange: (open: boolean) => void
	children: ReactNode
}

// A fold for the form fields a screen rarely needs.
export const MoreOptions = ({
	summary,
	open,
	onOpenChange,
	children,
}: MoreOptionsProps) => {
	const contentId = useId()

	return (
		<section className="rounded-xl border">
			<button
				type="button"
				aria-expanded={open}
				aria-controls={contentId}
				className="flex min-h-14 w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left"
				onClick={() => onOpenChange(!open)}
			>
				<span className="flex min-w-0 flex-1 flex-col gap-px">
					<span className="text-sm font-medium">Další možnosti</span>
					<span className="truncate text-xs text-muted-foreground">
						{summary}
					</span>
				</span>
				<ChevronDown
					aria-hidden="true"
					className={cn(
						"size-[18px] shrink-0 text-muted-foreground transition-transform",
						open && "rotate-180",
					)}
				/>
			</button>
			<div
				id={contentId}
				hidden={!open}
				className="flex flex-col gap-3.5 border-t px-3 py-3.5"
			>
				{children}
			</div>
		</section>
	)
}
