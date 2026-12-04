import { validator } from "hono/validator"
import type { z } from "zod"
import { Refusal } from "./refusal"

type ValidatedParams<
	Target extends "json" | "query",
	Schema extends z.ZodType,
> = { target: Target; schema: Schema }

export const validated = <
	Target extends "json" | "query",
	Schema extends z.ZodType,
>({
	target,
	schema,
}: ValidatedParams<Target, Schema>) =>
	validator(target, (value): z.output<Schema> => {
		const parsed = schema.safeParse(value)
		if (!parsed.success) throw new Refusal(400, "Neplatný požadavek.")
		return parsed.data
	})
