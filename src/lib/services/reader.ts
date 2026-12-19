import * as errors from './errors'
import type { IUnitOfWork } from './ports'

export function createReaderService(uow: IUnitOfWork) {
	return {
		getReader(id: string) {
			return uow.readers.get(id)
		},
	}
}

export function getRequiredReader(uow: IUnitOfWork, id: string) {
	const reader = uow.readers.get(id)
	if (!reader) throw new errors.NotFoundError('Reader')

	return reader
}
