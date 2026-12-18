import { SignInMenu } from "./sign-in-menu"

type SignInPromptProps = { text: string }

// What a signed-out visitor sees on a page that needs an account: why, and
// the same Přihlásit as in the header.
export const SignInPrompt = ({ text }: SignInPromptProps) => (
	<div className="flex flex-col items-center gap-3 py-10 text-center">
		<p className="text-sm text-muted-foreground">{text}</p>
		<SignInMenu variant="default" align="center" />
	</div>
)
