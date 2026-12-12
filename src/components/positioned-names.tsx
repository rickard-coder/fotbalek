import { Fragment } from "react"
import { positionLabel, positionShort } from "@/lib/positions"
import type { Role } from "../../worker/domain/positions"

type PositionTagProps = { role: Role }

export const PositionTag = ({ role }: PositionTagProps) => (
	<span className="ml-0.5 text-[11px] font-semibold text-muted-foreground">
		<span aria-hidden="true" title={positionLabel(role)}>
			{positionShort(role)}
		</span>
		<span className="sr-only"> ({positionLabel(role)})</span>
	</span>
)

type PositionedNamesProps = {
	seats: { id: string; name: string; role: Role | null }[]
}

// Like teamLabel, with a compact O / Ú after each player who has a position.
export const PositionedNames = ({ seats }: PositionedNamesProps) =>
	seats.map((seat, index) => (
		<Fragment key={seat.id}>
			{index > 0 && " & "}
			<span className="whitespace-nowrap">
				{seats.length > 1 ? seat.name.split(" ")[0] : seat.name}
				{seat.role && <PositionTag role={seat.role} />}
			</span>
		</Fragment>
	))
