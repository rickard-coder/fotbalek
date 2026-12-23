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
import { errorText } from "./error-text"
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
				Načítám žádost…
			</p>
		)
	}

	if (decision.isSuccess) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Hotovo, vrať se do agenta</CardTitle>
					<CardDescription role="status">
						{decision.variables.approve
							? "Přístup je povolený. Tuhle stránku můžeš zavřít."
							: "Přístup je odmítnutý. Tuhle stránku můžeš zavřít."}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Link to="/ucet" className="text-sm font-medium underline">
						Moji agenti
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
					<CardTitle>Propojení se nepovedlo</CardTitle>
					<CardDescription role="alert">{errorText(error)}</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-2">
					<Button disabled={consent.isFetching} onClick={restart}>
						Zkusit znovu
					</Button>
					<Button variant="outline" asChild>
						<Link to="/ucet">Můj účet</Link>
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
					<bdi>{clientDomain ?? clientName}</bdi> chce přístup do Fotbálku
				</CardTitle>
				<CardDescription className="wrap-anywhere">
					{clientDomain ? (
						<>
							Představuje se jako <bdi>„{clientName}“</bdi>.
						</>
					) : (
						"Jméno si agent zvolil sám, není ověřené."
					)}
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-5">
				<dl className="flex flex-col gap-3">
					<Fact label="Tvůj účet">{userName}</Fact>
					<Fact label="Co bude smět">
						Všechno, co můžeš ve Fotbálku ty. Změny budou v historii pod tvým
						jménem.
					</Fact>
					<Fact label="Kam přístup půjde">
						<bdi>{redirectHost}</bdi>
						{redirectIsLoopback && (
							<span className="mt-1 block text-muted-foreground">
								Je to aplikace na tomhle počítači. Pokračuj, jen když propojení
								právě spouštíš ty.
							</span>
						)}
					</Fact>
				</dl>
				<div className="flex flex-col gap-2">
					<Button disabled={decision.isPending} onClick={() => decide(true)}>
						Povolit
					</Button>
					<Button
						variant="outline"
						disabled={decision.isPending}
						onClick={() => decide(false)}
					>
						Odmítnout
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}
