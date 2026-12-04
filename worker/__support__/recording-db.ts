import { env } from "cloudflare:workers"
import { drizzle } from "drizzle-orm/d1"
import * as schema from "../db/schema"

type Recorded = { sql: string; params: unknown[] }

export const recordingDb = () => {
	const recorded: Recorded[] = []
	const binding = new Proxy(env.DB, {
		get: (target, key) => {
			if (key !== "prepare") {
				const value = Reflect.get(target, key)
				return typeof value === "function" ? value.bind(target) : value
			}
			return (sql: string) => {
				const entry: Recorded = { sql, params: [] }
				recorded.push(entry)
				const statement = target.prepare(sql)
				const bind = statement.bind.bind(statement)
				statement.bind = (...params: unknown[]) => {
					entry.params = params
					return bind(...params)
				}
				return statement
			}
		},
	})
	const rowsRead = async () => {
		let total = 0
		for (const { sql, params } of recorded) {
			const { meta } = await env.DB.prepare(sql)
				.bind(...params)
				.all()
			total += meta.rows_read
		}
		return total
	}
	return { db: drizzle(binding, { schema }), rowsRead }
}
