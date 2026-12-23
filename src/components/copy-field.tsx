import { Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { copyText } from "@/lib/copy-text"

type CopyFieldProps = { label: string; value: string }

// An address to hand on: a tap selects it, the button copies it.
export const CopyField = ({ label, value }: CopyFieldProps) => (
	<div className="flex gap-2">
		<Input
			readOnly
			aria-label={label}
			value={value}
			onFocus={(event) => event.target.select()}
		/>
		<Button
			variant="outline"
			size="icon"
			aria-label={`Copy ${label.toLowerCase()}`}
			onClick={() => copyText(value)}
		>
			<Copy />
		</Button>
	</div>
)
