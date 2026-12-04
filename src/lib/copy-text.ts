import { toast } from "sonner"

export const copyText = async (text: string) => {
	try {
		await navigator.clipboard.writeText(text)
		toast.success("Odkaz zkopírován.")
	} catch {
		toast.error("Odkaz se nepovedlo zkopírovat.")
	}
}
