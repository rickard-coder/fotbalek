import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate, useParams } from "@tanstack/react-router"
import { type ReactNode, useState } from "react"
import { Button } from "@/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { api, failure } from "@/lib/api"
import { cn } from "@/lib/utils"
import { addPasskey, useRedeemInvite } from "./use-redeem-invite"

type ShellProps = { children: ReactNode }

const Shell = ({ children }: ShellProps) => (
	<Card className="mx-auto w-full max-w-md">{children}</Card>
)

type Choice = { kind: "player"; id: string } | { kind: "new" }

export const InvitePage = () => {
	const { token } = useParams({ from: "/pozvanka/$token" })
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	const redeem = useRedeemInvite()
	const [choice, setChoice] = useState<Choice | null>(null)
	const [newName, setNewName] = useState("")
	const [signedInAs, setSignedInAs] = useState<string | null>(null)
	const [passkeyFailed, setPasskeyFailed] = useState(false)
	const [adding, setAdding] = useState(false)

	const preview = useQuery({
		queryKey: ["invite", token],
		retry: false,
		queryFn: async () => {
			const response = await api.api.invites[":token"].$get({
				param: { token },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
	})

	const finish = () => navigate({ to: "/" })

	const registerPasskey = async (name: string) => {
		setAdding(true)
		try {
			await addPasskey({ name })
			await queryClient.invalidateQueries({ queryKey: ["passkeys"] })
			await finish()
		} catch {
			setPasskeyFailed(true)
		} finally {
			setAdding(false)
		}
	}

	const submit = async (body: {
		playerId?: string
		newPlayerName?: string
	}) => {
		const redeemed = await redeem
			.mutateAsync({ token, ...body })
			.catch(() => null)
		if (!redeemed) return
		setSignedInAs(redeemed.user.name)
		await registerPasskey(redeemed.user.name)
	}

	const canSubmit =
		choice?.kind === "player" ||
		(choice?.kind === "new" && newName.trim() !== "")

	if (preview.isPending) {
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				Načítám pozvánku…
			</p>
		)
	}

	if (preview.isError) {
		return (
			<Shell>
				<CardHeader>
					<CardTitle>Pozvánka nejde použít</CardTitle>
					<CardDescription role="alert">
						{preview.error.message}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Link to="/" className="text-sm underline">
						Zpět na přehled
					</Link>
				</CardContent>
			</Shell>
		)
	}

	if (signedInAs !== null) {
		return (
			<Shell>
				<CardHeader>
					<CardTitle>Ahoj {signedInAs}</CardTitle>
					<CardDescription>
						{passkeyFailed
							? "Bez passkey se příště nepřihlásíš."
							: "Přidávám passkey, kterým se příště přihlásíš."}
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-2">
					{passkeyFailed && (
						<>
							<Button
								disabled={adding}
								onClick={() => registerPasskey(signedInAs)}
							>
								Přidat passkey
							</Button>
							<Button variant="ghost" onClick={finish}>
								Pokračovat bez passkey
							</Button>
						</>
					)}
				</CardContent>
			</Shell>
		)
	}

	if (preview.data.kind === "recovery") {
		return (
			<Shell>
				<CardHeader>
					<CardTitle>Obnovit přístup</CardTitle>
					<CardDescription>
						Správce ti poslal odkaz k obnově účtu. Po obnově si přidáš nový
						passkey.
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-2">
					<Button disabled={redeem.isPending} onClick={() => submit({})}>
						Obnovit přístup
					</Button>
					{redeem.isError && (
						<p role="alert" className="text-sm text-destructive">
							{redeem.error.message}
						</p>
					)}
				</CardContent>
			</Shell>
		)
	}

	return (
		<Shell>
			<CardHeader>
				<CardTitle>Kdo jsi?</CardTitle>
				<CardDescription>
					{preview.data.kind === "setup"
						? "Založ první účet. Budeš správce."
						: "Vyber sebe v seznamu, nebo se přidej jako nový hráč."}
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-3">
				<div className="flex flex-col gap-1.5">
					{(preview.data.players ?? []).map((player) => (
						<button
							key={player.id}
							type="button"
							aria-pressed={
								choice?.kind === "player" && choice.id === player.id
							}
							onClick={() => setChoice({ kind: "player", id: player.id })}
							className={cn(
								"flex min-h-11 items-center rounded-lg border px-3 text-left text-sm font-medium",
								choice?.kind === "player" &&
									choice.id === player.id &&
									"border-primary bg-muted",
							)}
						>
							{player.name}
						</button>
					))}
					<button
						type="button"
						aria-pressed={choice?.kind === "new"}
						onClick={() => setChoice({ kind: "new" })}
						className={cn(
							"flex min-h-11 items-center rounded-lg border border-dashed px-3 text-left text-sm font-medium",
							choice?.kind === "new" && "border-solid border-primary bg-muted",
						)}
					>
						Jsem nový hráč
					</button>
				</div>
				{choice?.kind === "new" && (
					<Input
						aria-label="Tvoje jméno"
						placeholder="Tvoje jméno"
						value={newName}
						autoComplete="off"
						onChange={(event) => setNewName(event.target.value)}
					/>
				)}
				{redeem.isError && (
					<p role="alert" className="text-sm text-destructive">
						{redeem.error.message}
					</p>
				)}
				<Button
					disabled={!canSubmit || redeem.isPending}
					onClick={() =>
						submit(
							choice?.kind === "player"
								? { playerId: choice.id }
								: { newPlayerName: newName.trim() },
						)
					}
				>
					Pokračovat
				</Button>
			</CardContent>
		</Shell>
	)
}
