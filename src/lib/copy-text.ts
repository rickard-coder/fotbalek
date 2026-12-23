import { toast } from "sonner"

export const copyText = async (text: string) => {
	try {
		await navigator.clipboard.writeText(text)
		toast.success("Link copied.")
	} catch {
		toast.error("Couldn't copy the link.")
	}
}
