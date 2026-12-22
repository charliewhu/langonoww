import type { IReaderRepository, IUnitOfWork } from '#lib/services/ports'

export interface TransactionCapability {
	start(): void
	commit(): void
	rollback(): void
}

export interface UnitOfWorkDependencies {
	transaction: TransactionCapability
	readers: IReaderRepository
	persist?: () => Promise<unknown>
}

export function createUnitOfWork({ transaction, readers, persist }: UnitOfWorkDependencies) {
	const unitOfWork: IUnitOfWork = {
		get readers() {
			return readers
		},
		execute,
	}

	async function execute<T>(work: (uow: IUnitOfWork) => Promise<T>) {
		transaction.start()
		let result: T
		try {
			result = await work(unitOfWork)
			transaction.commit()
		} catch (error) {
			transaction.rollback()
			throw error
		}

		await persist?.()
		return result
	}

	return unitOfWork
}
