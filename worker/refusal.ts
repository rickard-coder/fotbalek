type RefusalStatus = 400 | 401 | 403 | 404 | 409 | 410

export class Refusal extends Error {
	status: RefusalStatus

	constructor(status: RefusalStatus, message: string) {
		super(message)
		this.status = status
	}
}
