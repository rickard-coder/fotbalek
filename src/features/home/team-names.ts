import type { LiveMatch } from "@/lib/api-types"

export const teamNames = (seats: LiveMatch["blue"]) =>
	seats.map((seat) => seat.name).join(" & ")
