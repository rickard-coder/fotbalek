import type { ReactNode } from "react"

type PageTitleProps = { title: string; children?: ReactNode }

// The page heading, with the page's own controls (clock, ⋯ menu) on the right.
export const PageTitle = ({ title, children }: PageTitleProps) => (
	<div className="flex min-h-10 items-center justify-between gap-3">
		<h1 className="min-w-0 truncate text-lg font-semibold">{title}</h1>
		{children && (
			<div className="flex shrink-0 items-center gap-3">{children}</div>
		)}
	</div>
)
