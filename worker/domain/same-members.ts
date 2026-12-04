type SameMembersParams = { left: (string | null)[]; right: (string | null)[] }

export const sameMembers = ({ left, right }: SameMembersParams) =>
	left.length === right.length &&
	left.every((member) => right.includes(member)) &&
	right.every((member) => left.includes(member))
