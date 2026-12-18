import type { Store } from 'tinybase/with-schemas'
import { TinybaseDictionaryRepository } from '#lib/adapters/dictionaryRepository'
import { TinybaseRepository, type TablesHandle } from '#lib/adapters/repository'
import type { TinybaseSchema } from '#lib/adapters/tinybase'
import type { IUnitOfWork } from '#lib/services'

export function createUow(initialDb: Store<TinybaseSchema>, tables: TablesHandle) {
	const readers = new TinybaseRepository(initialDb, tables)
	const dictionaries = new TinybaseDictionaryRepository(initialDb)
	let activeTransaction: { committed: boolean } | undefined

	async function commit() {
		if (!activeTransaction) return
		activeTransaction.committed = true
	}

	async function execute<T>(work: (uow: IUnitOfWork) => Promise<T>) {
		initialDb.startTransaction()
		const transaction = { committed: false }
		activeTransaction = transaction

		try {
			const result = await work(unitOfWork)
			if (transaction.committed) {
				initialDb.finishTransaction()
			} else {
				initialDb.finishTransaction(() => true)
			}
			return result
		} catch (error) {
			initialDb.finishTransaction(() => true)
			throw error
		} finally {
			if (activeTransaction === transaction) activeTransaction = undefined
		}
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
