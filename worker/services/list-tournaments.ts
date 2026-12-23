import type { Db } from "../db/get-db"
import { loadTournaments } from "./load-tournament"

type ListTournamentsParams = { db: Db }

export const listTournaments = async ({ db }: ListTournamentsParams) =>
	(await loadTournaments({ db })).map(({ snapshot, entrants, progress }) => {
		const [row] = snapshot.rows.tournament
		return {
			id: row.id,
			name: row.name,
			format: row.format,
			mode: row.mode,
			createdAt: row.createdAt,
			entrants: entrants.filter((listed) => listed.removedAt === null).length,
			finished: progress.finished,
			winner:
				entrants.find((listed) => listed.id === progress.winner)?.label ?? null,
		}
	})
