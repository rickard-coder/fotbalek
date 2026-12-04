import type { LiveMatch } from "@/lib/api-types"
import { teamLabel } from "@/lib/team-label"

export const teamNames = (seats: LiveMatch["blue"]) =>
	teamLabel(seats.map((seat) => seat.name))
