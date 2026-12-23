import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { PageTitle } from "@/components/page-title"
import { SignInPrompt } from "@/components/sign-in-prompt"
import { Button } from "@/components/ui/button"
import { useMe } from "@/lib/use-me"
import { ConsentCard } from "./consent-card"
import { errorText } from "./error-text"

// Where an agent sends its person to allow it in (OAuth consent).
export const ConnectPage = () => {
	const me = useMe()
	const [search] = useState(() => window.location.search)

	const content = () => {
		if (!search) {
			return (
				<div className="flex flex-col items-center gap-3 py-10 text-center">
					<p className="text-sm text-muted-foreground">
						Propojení se spouští v agentovi. Návod najdeš na svém účtu.
					</p>
					<Button variant="outline" asChild>
						<Link to="/ucet">Můj účet</Link>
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
					Načítám…
				</p>
			)
		}
		if (me.isError) {
			return (
				<div className="flex flex-col items-center gap-3 py-10 text-center">
					<p role="alert" className="text-sm text-destructive">
						{errorText(me.error)}
					</p>
					<Button
						variant="outline"
						disabled={me.isFetching}
						onClick={() => me.refetch()}
					>
						Zkusit znovu
					</Button>
				</div>
			)
		}
		return <SignInPrompt text="Agent chce přístup do Fotbálku. Přihlas se." />
	}

	return (
		<>
			<PageTitle title="Propojit agenta" />
			{content()}
		</>
	)
}
