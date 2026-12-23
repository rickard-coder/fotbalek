import type { z } from "zod"
import type { AgentApi } from "./agent-api"

type ToolContext = { api: AgentApi }

// read: changes nothing. write: adds or changes something, and it can be taken
// back. destructive: deletes, revokes or lets somebody in; clients ask before it runs.
type ToolKind = "read" | "write" | "destructive"

export type ToolDefinition<Input extends z.ZodObject = z.ZodObject> = {
	name: string
	title: string
	description: string
	kind: ToolKind
	input: Input
	run: (args: z.output<Input>, context: ToolContext) => Promise<unknown>
}

// Keeps each tool's arguments typed by its own schema, then lets tools of
// different schemas share one list.
export const defineTool = <Input extends z.ZodObject>(
	tool: ToolDefinition<Input>,
) => tool as unknown as ToolDefinition
