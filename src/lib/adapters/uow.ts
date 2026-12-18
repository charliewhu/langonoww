import type { IDictionaryRepository, IReaderRepository, IUnitOfWork } from '#lib/services/ports'
import type { ReadingStore } from './db'

interface UowDependencies {
	store: ReadingStore
	readers: IReaderRepository
	dictionaries: IDictionaryRepository
	persist?: () => Promise<unknown>
}

export function createUow({ store, readers, dictionaries, persist }: UowDependencies) {
	const unitOfWork: IUnitOfWork = {
		get readers() {
			return readers
		},
		get dictionaries() {
			return dictionaries
		},
		execute,
	}

	async function execute<T>(work: (uow: IUnitOfWork) => Promise<T>) {
		store.startTransaction()
		let result: T
		try {
			result = await work(unitOfWork)
			store.finishTransaction()
		} catch (error) {
			store.finishTransaction(() => true)
			throw error
		}

		await persist?.()
		return result
	}

	return unitOfWork
}
