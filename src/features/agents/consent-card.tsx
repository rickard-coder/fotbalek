import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import { useConsent } from "./use-consent"

type ConsentCardProps = { search: string; userId: string; userName: string }
type FactProps = { label: string; children: ReactNode }

const Fact = ({ label, children }: FactProps) => (
	<div className="flex flex-col gap-0.5">
		<dt className="text-xs text-muted-foreground">{label}</dt>
		<dd className="text-sm wrap-anywhere">{children}</dd>
	</div>
)

export const ConsentCard = ({ search, userId, userName }: ConsentCardProps) => {
	const { consent, decision, restart } = useConsent({ search, userId })

	if (consent.isPending) {
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				Loading…
			</p>
		)
	}

	if (decision.isSuccess) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Go back to your agent</CardTitle>
					<CardDescription role="status">
						{decision.variables.approve ? "Access allowed." : "Access denied."}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Link to="/ucet" className="text-sm font-medium underline">
						Account
					</Link>
				</CardContent>
			</Card>
		)
	}

	if (consent.isError || decision.isError) {
		const error = (consent.error ?? decision.error)!
		return (
			<Card>
				<CardHeader>
					<CardTitle>Couldn't connect</CardTitle>
					<CardDescription role="alert">{error.message}</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-2">
					<Button disabled={consent.isFetching} onClick={restart}>
						Try again
					</Button>
					<Button variant="outline" asChild>
						<Link to="/ucet">Account</Link>
					</Button>
				</CardContent>
			</Card>
		)
	}

	const { handle, clientName, clientDomain, redirectHost, redirectIsLoopback } =
		consent.data
	const decide = (approve: boolean) => decision.mutate({ handle, approve })

	// The name and hosts come from the agent: plain text only, never its links or logo.
	return (
		<Card>
			<CardHeader>
				<CardTitle className="leading-snug wrap-anywhere">
					<bdi>{clientDomain ?? clientName}</bdi> wants access to Fotbálek
				</CardTitle>
				<CardDescription className="wrap-anywhere">
					{clientDomain ? (
						<>
							It calls itself <bdi>“{clientName}”</bdi>.
						</>
					) : (
						"The agent picked this name itself. It isn't verified."
					)}
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-5">
				<dl className="flex flex-col gap-3">
					<Fact label="Your account">{userName}</Fact>
					<Fact label="What it can do">
						Everything you can, under your name.
					</Fact>
					<Fact label="Where access goes">
						<bdi>{redirectHost}</bdi>
						<span className="mt-1 block text-muted-foreground">
							{redirectIsLoopback && "An app on this computer. "}
							Continue only if you started this yourself.
						</span>
					</Fact>
				</dl>
				<div className="flex flex-col gap-2">
					<Button disabled={decision.isPending} onClick={() => decide(true)}>
						Allow
					</Button>
					<Button
						variant="outline"
						disabled={decision.isPending}
						onClick={() => decide(false)}
					>
						Deny
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}
