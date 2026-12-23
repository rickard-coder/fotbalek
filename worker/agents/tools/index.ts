import { accountTools } from "./account"
import { adminTools } from "./admin"
import { historyTools } from "./history"
import { liveTools } from "./live"
import { matchesTools } from "./matches"
import { playersTools } from "./players"
import { statsTools } from "./stats"
import { tournamentsTools } from "./tournaments"

export const TOOLS = [
	...matchesTools,
	...liveTools,
	...playersTools,
	...tournamentsTools,
	...statsTools,
	...historyTools,
	...accountTools,
	...adminTools,
]
