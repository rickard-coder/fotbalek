import { useMe } from "@/lib/use-me"
import { LoadError } from "./load-error"
import { SignInMenu } from "./sign-in-menu"

type SignInPromptProps = { text: string }

// What a signed-out visitor sees on a page that needs an account: why, and
// the same Sign in as in the header. When it isn't known who they are, that
// is the problem to show, not a sign-in they may already have.
export const SignInPrompt = ({ text }: SignInPromptProps) => {
	const me = useMe()
	if (me.isError) return <LoadError error={me.error} onRetry={me.refetch} />
	return (
		<div className="flex flex-col items-center gap-3 py-10 text-center">
			<p className="text-sm text-muted-foreground">{text}</p>
			<SignInMenu variant="default" align="center" />
		</div>
	)
}
