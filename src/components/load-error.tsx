import { Button } from "@/components/ui/button"

type LoadErrorProps = { error: Error | null; onRetry: () => unknown }

// Something did not load: why, and a way to ask again.
export const LoadError = ({ error, onRetry }: LoadErrorProps) => (
	<div
		role="alert"
		className="flex flex-col items-center gap-3 px-4 py-8 text-center"
	>
		<p className="text-sm text-destructive">{error?.message}</p>
		<Button variant="outline" onClick={() => onRetry()}>
			Try again
		</Button>
	</div>
)
