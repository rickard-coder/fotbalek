type Versioned = { version: number }
type NewestLiveParams<Match extends Versioned> = {
	cached: Match | undefined
	incoming: Match
}

export const newestLive = <Match extends Versioned>({
	cached,
	incoming,
}: NewestLiveParams<Match>) =>
	cached !== undefined && cached.version > incoming.version ? cached : incoming
