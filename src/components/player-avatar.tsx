import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"

type PlayerAvatarProps = { initials: string; className?: string }

export const PlayerAvatar = ({ initials, className }: PlayerAvatarProps) => (
	<Avatar className={cn("size-[34px]", className)}>
		<AvatarFallback className="bg-muted text-xs font-semibold text-foreground/80">
			{initials}
		</AvatarFallback>
	</Avatar>
)
