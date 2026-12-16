import { getTables } from '#lib/adapters/tinybase'
import { TinybaseRepository, type TablesHandle } from '#lib/adapters/repository'
import type { Store } from 'tinybase/with-schemas'
import { store } from '#lib/adapters/db'
import type { TinybaseSchema } from '#lib/adapters/tinybase'
import type { IUnitOfWork } from '#lib/services'

type IStore = Store<TinybaseSchema>

function useTinybaseUow(initialDb: IStore = store) {
	let tables: TablesHandle | undefined
	let readers: TinybaseRepository | undefined
	let activeTransaction: { committed: boolean } | undefined

	function init() {
		if (tables) return
		const handle = getTables(initialDb)
		tables = handle
		readers = new TinybaseRepository(initialDb, handle)
	}

	function getReaders() {
		if (!readers) throw new Error('Unit of work not initialised')
		return readers
	}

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

	const unitOfWork: IUnitOfWork & {
		init: typeof init
		readonly tables: TablesHandle | undefined
	} = {
		init,
		get tables() {
			return tables
		},
		get readers() {
			return getReaders()
		},
		execute,
		commit,
	}

	return unitOfWork
}

export type TinybaseUow = ReturnType<typeof useTinybaseUow>
export const uow = useTinybaseUow()
