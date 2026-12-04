import { cn } from "@/lib/utils"

type FormChipProps = { result: "V" | "P"; size?: "sm" | "md" }

export const FormChip = ({ result, size = "sm" }: FormChipProps) => (
	<span
		className={cn(
			"flex items-center justify-center border font-semibold",
			size === "sm"
				? "size-4 rounded-[4px] text-[10px]"
				: "size-[22px] rounded-[5px] text-[11px]",
			result === "V"
				? "border-primary bg-primary text-primary-foreground"
				: "border-border bg-background text-muted-foreground",
		)}
	>
		{result}
	</span>
)
