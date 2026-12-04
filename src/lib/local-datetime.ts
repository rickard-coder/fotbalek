const pad = (value: number) => String(value).padStart(2, "0")

export const toLocalInput = (ms: number) => {
	const date = new Date(ms)
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export const fromLocalInput = (value: string) => new Date(value).getTime()
