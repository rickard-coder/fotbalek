import { z } from "zod"

// Upper bounds on what a request may send, so an oversized one is refused
// before any work is done.

export const MAX_ID_LENGTH = 64
// A name as typed, before it is cleaned.
export const MAX_NAME_LENGTH = 200
export const MAX_TEAM_SIZE = 2
export const MAX_ENTRANTS = 64

export const idInput = z.string().min(1).max(MAX_ID_LENGTH)
export const nameInput = z.string().max(MAX_NAME_LENGTH)
export const teamInput = z.array(idInput).max(MAX_TEAM_SIZE)
