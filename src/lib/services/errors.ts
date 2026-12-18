export type NotFoundEntity = 'Reader' | 'Text' | 'Word'

export class NotFoundError extends Error {
	readonly entity: NotFoundEntity

	constructor(entity: NotFoundEntity) {
		super(`${entity} not found`)
		this.name = 'NotFoundError'
		this.entity = entity
	}
}
