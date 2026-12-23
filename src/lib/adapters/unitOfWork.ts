import type * as readingSchema from '#lib/adapters/reading/schema'
import type { IReaderRepository, IUnitOfWork } from '#lib/services/ports'

export interface UnitOfWorkDependencies {
	connection: readingSchema.ReadingConnection
	readers: IReaderRepository
}

export function createUnitOfWork({ connection, readers }: UnitOfWorkDependencies) {
	const { store, save } = connection
	const unitOfWork: IUnitOfWork = {
		get readers() {
			return readers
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

		await save()
		return result
	}

	return unitOfWork
}
