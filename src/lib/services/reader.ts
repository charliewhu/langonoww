import type { IUnitOfWork } from './ports'

export function createReaderService(uow: IUnitOfWork) {
	return {
		getReader(id: string) {
			const reader = uow.readers.get(id)
			if (!reader) throw new Error('Reader not found')

			return reader
		},
	}
}
