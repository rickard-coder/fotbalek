import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate, useParams } from "@tanstack/react-router"
import { type ReactNode, useState } from "react"
import { toast } from "sonner"
import { LoadError } from "@/components/load-error"
import { Button } from "@/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { api, failure, isRefusal } from "@/lib/api"
import { useMe } from "@/lib/use-me"
import { cn } from "@/lib/utils"
import { addPasskey, useRedeemInvite } from "./use-redeem-invite"

type ShellProps = { children: ReactNode }

const Shell = ({ children }: ShellProps) => (
	<Card className="mx-auto w-full max-w-md">{children}</Card>
)

const AlreadySignedIn = () => {
	const me = useMe()
	return (
		me.data && (
			<CardDescription>
				You're already signed in as {me.data.name}.
			</CardDescription>
		)
	)
}

type Choice = { kind: "player"; id: string } | { kind: "new" }

export const InvitePage = () => {
	const { token } = useParams({ from: "/pozvanka/$token" })
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	const redeem = useRedeemInvite()
	const [choice, setChoice] = useState<Choice | null>(null)
	const [newName, setNewName] = useState("")
	const [signedInAs, setSignedInAs] = useState<string | null>(null)
	const [adding, setAdding] = useState(false)

	// Asked once per visit: after it is redeemed, the invite counts as used.
	const preview = useQuery({
		queryKey: ["invite", token],
		staleTime: "static",
		gcTime: 0,
		queryFn: async () => {
			const response = await api.api.invites.preview.$post({
				json: { token },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
	})

	const finish = () => navigate({ to: "/" })

	const registerPasskey = async (name: string) => {
		setAdding(true)
		try {
			if (!(await addPasskey({ name }))) return
			await queryClient.invalidateQueries({ queryKey: ["passkeys"] })
			await finish()
		} catch (error) {
			toast.error((error as Error).message)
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

	// First of all: from here on the account exists, whatever became of the invite.
	if (signedInAs !== null) {
		return (
			<Shell>
				<CardHeader>
					<CardTitle>Hi {signedInAs}</CardTitle>
					<CardDescription>
						{adding
							? "Adding a passkey…"
							: "Without a passkey you can't sign in next time."}
					</CardDescription>
				</CardHeader>
				{!adding && (
					<CardContent className="flex flex-col gap-2">
						<Button onClick={() => registerPasskey(signedInAs)}>
							Add passkey
						</Button>
						<Button variant="ghost" onClick={finish}>
							Continue without a passkey
						</Button>
					</CardContent>
				)}
			</Shell>
		)
	}

	if (preview.isPending) {
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				Loading…
			</p>
		)
	}

	if (preview.isError) {
		if (!isRefusal(preview.error)) {
			return <LoadError error={preview.error} onRetry={preview.refetch} />
		}
		return (
			<Shell>
				<CardHeader>
					<CardTitle role="alert">{preview.error.message}</CardTitle>
				</CardHeader>
				<CardContent>
					<Link to="/" className="text-sm underline">
						Back to Home
					</Link>
				</CardContent>
			</Shell>
		)
	}

	const refusal = redeem.isError && (
		<p role="alert" className="text-sm text-destructive">
			{redeem.error.message}
		</p>
	)

	if (preview.data.kind === "recovery") {
		return (
			<Shell>
				<CardHeader>
					<CardTitle>Restore access: {preview.data.accountName}</CardTitle>
					<AlreadySignedIn />
				</CardHeader>
				<CardContent className="flex flex-col gap-2">
					<Button disabled={redeem.isPending} onClick={() => submit({})}>
						Restore access
					</Button>
					{refusal}
				</CardContent>
			</Shell>
		)
	}

	return (
		<Shell>
			<CardHeader>
				<CardTitle>Who are you?</CardTitle>
				{preview.data.kind === "setup" && (
					<CardDescription>You'll be the admin.</CardDescription>
				)}
				<AlreadySignedIn />
			</CardHeader>
			<CardContent>
				<form
					className="flex flex-col gap-3"
					onSubmit={(event) => {
						event.preventDefault()
						if (!canSubmit || redeem.isPending) return
						submit(
							choice?.kind === "player"
								? { playerId: choice.id }
								: { newPlayerName: newName.trim() },
						)
					}}
				>
					<div className="flex flex-col gap-1.5">
						{preview.data.players.map((player) => (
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
								choice?.kind === "new" &&
									"border-solid border-primary bg-muted",
							)}
						>
							I'm a new player
						</button>
					</div>
					{choice?.kind === "new" && (
						<Input
							aria-label="Your name"
							placeholder="Your name"
							value={newName}
							autoComplete="off"
							onChange={(event) => setNewName(event.target.value)}
						/>
					)}
					{refusal}
					<Button type="submit" disabled={!canSubmit || redeem.isPending}>
						Continue
					</Button>
				</form>
			</CardContent>
		</Shell>
	)
}
