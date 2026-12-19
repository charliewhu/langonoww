import * as validation from '#lib/domain/validation'

export class User {
	readonly id: string

	private constructor(id: string) {
		this.id = id
	}

	static create(id: string = crypto.randomUUID()) {
		validation.assertNonEmptyString(id, 'user id')
		return new User(id)
	}

	static reconstitute({ id }: { id: string }) {
		validation.assertNonEmptyString(id, 'user id')
		return new User(id)
	}
}
