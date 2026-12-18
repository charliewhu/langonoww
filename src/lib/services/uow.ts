import type { TinybaseStore } from '#lib/adapters/db'
import type * as domain from '#lib/domain'
import type { IDictionaryRepository, IRepository, IUnitOfWork } from '#lib/services'

interface UowDependencies {
	store: TinybaseStore
	readers: IRepository<domain.Reader>
	dictionaries: IDictionaryRepository
	persist?: () => Promise<unknown>
}

export function createUow({ store, readers, dictionaries, persist }: UowDependencies) {
	let activeTransaction: { committed: boolean } | undefined

	async function commit() {
		if (!activeTransaction) return
		activeTransaction.committed = true
	}

	async function execute<T>(work: (uow: IUnitOfWork) => Promise<T>) {
		store.startTransaction()
		const transaction = { committed: false }
		activeTransaction = transaction

		let result: T
		try {
			result = await work(unitOfWork)
			if (transaction.committed) {
				store.finishTransaction()
			} else {
				store.finishTransaction(() => true)
			}
		} catch (error) {
			store.finishTransaction(() => true)
			throw error
		} finally {
			if (activeTransaction === transaction) activeTransaction = undefined
		}

		if (transaction.committed) await persist?.()
		return result
	}

	const unitOfWork: IUnitOfWork = {
		get readers() {
			return readers
		},
		get dictionaries() {
			return dictionaries
		},
		execute,
		commit,
	}

	return unitOfWork
}
