import * as domain from '#lib/domain'
import * as errors from '#lib/services/errors'
import type { IUnitOfWork } from '#lib/services/ports'

export function createReaderService(uow: IUnitOfWork, user: domain.User) {
	function readerIdFor(language: domain.Language) {
		return domain.readerIdFor(user.id, language.code)
	}

	function getReader(language: domain.Language) {
		return uow.readers.get(readerIdFor(language))
	}

	async function ensureReader(language: domain.Language) {
		const existing = getReader(language)
		if (existing) return existing

		return uow.execute(async (uow) => {
			const currentReader = uow.readers.get(readerIdFor(language))
			if (currentReader) return currentReader

			const newReader = domain.Reader.create({ user, language })
			uow.readers.save(newReader)
			return newReader
		})
	}

	return {
		getReader,
		ensureReader,
	}
}

export function getRequiredReader(uow: IUnitOfWork, user: domain.User, language: domain.Language) {
	const reader = uow.readers.get(domain.readerIdFor(user.id, language.code))
	if (!reader) throw new errors.NotFoundError('Reader')

	return reader
}

export function getOrCreateReader(uow: IUnitOfWork, user: domain.User, language: domain.Language) {
	const readerId = domain.readerIdFor(user.id, language.code)
	return uow.readers.get(readerId) ?? domain.Reader.create({ user, language })
}
