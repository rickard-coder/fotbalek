import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { PageTitle } from "@/components/page-title"
import { SignInPrompt } from "@/components/sign-in-prompt"
import { Button } from "@/components/ui/button"
import { useMe } from "@/lib/use-me"
import { ConsentCard } from "./consent-card"

// Where an agent sends its person to allow it in (OAuth consent).
export const ConnectPage = () => {
	const me = useMe()
	const [search] = useState(() => window.location.search)

	const content = () => {
		if (!search) {
			return (
				<div className="flex flex-col items-center gap-3 py-10 text-center">
					<p className="text-sm text-muted-foreground">
						Start the connection in your agent. The address is in your account.
					</p>
					<Button variant="outline" asChild>
						<Link to="/ucet">Account</Link>
					</Button>
				</div>
			)
		}
		if (me.data) {
			return (
				<ConsentCard
					key={me.data.id}
					search={search}
					userId={me.data.id}
					userName={me.data.name}
				/>
			)
		}
		if (me.isPending) {
			return (
				<p className="py-10 text-center text-sm text-muted-foreground">
					Loading…
				</p>
			)
		}
		return (
			<SignInPrompt text="An agent wants access to Fotbálek. Sign in to continue." />
		)
	}

	return (
		<>
			<PageTitle title="Connect an agent" />
			{content()}
		</>
	)
}
