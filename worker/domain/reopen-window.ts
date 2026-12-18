// A match finished by its winning goal can be reopened this long after, by taking that goal back.
export const REOPEN_MS = 10 * 60 * 1000

type ReopenOpenParams = { finishedAt: number; now: number }

export const reopenOpen = ({ finishedAt, now }: ReopenOpenParams) =>
	now - finishedAt < REOPEN_MS
