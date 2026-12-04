const fold = (text: string) =>
	text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("cs").trim()

type FilterPlayersParams<Player extends { name: string }> = {
	players: Player[]
	typed: string
}

export const filterPlayers = <Player extends { name: string }>({
	players,
	typed,
}: FilterPlayersParams<Player>) => {
	const needle = fold(typed)
	return players.filter((player) => fold(player.name).includes(needle))
}

type HasPlayerNamedParams = { players: { name: string }[]; typed: string }

export const hasPlayerNamed = ({ players, typed }: HasPlayerNamedParams) =>
	players.some((player) => fold(player.name) === fold(typed))
