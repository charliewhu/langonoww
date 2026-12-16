import { getTables as tinybaseGetTables } from 'tinybase/ui-svelte'
import type { WithSchemas } from 'tinybase/ui-svelte/with-schemas'
import { TinybaseRepository, type TablesHandle } from '#lib/adapters/repository'
import type { Store } from 'tinybase/with-schemas'
import { store, type tablesSchema } from '#lib/adapters/db'
import type { NoValuesSchema } from 'tinybase'

type IStore = Store<[typeof tablesSchema, NoValuesSchema]>
const getTables = tinybaseGetTables as unknown as WithSchemas<
	[typeof tablesSchema, NoValuesSchema]
>['getTables']

function useTinybaseUow(initialDb: IStore = store) {
	let tables: TablesHandle | undefined
	let readers: TinybaseRepository | undefined

	function init() {
		tables = getTables(initialDb)
		readers = new TinybaseRepository(initialDb, tables)
	}

	function getReaders() {
		if (!readers) throw new Error('Unit of work not initialised')
		return readers
	}

	async function execute<T>(work: (uow: ReturnType<typeof useTinybaseUow>) => Promise<T>) {
		initialDb.startTransaction()
		const result = await work({
			db: initialDb,
			get tables() {
				return tables
			},
			get readers() {
				return getReaders()
			},
			init,
			execute,
			commit,
			rollback,
		})
		rollback()
		return result
	}

	async function commit() {
		initialDb.finishTransaction()
	}

	async function rollback() {
		initialDb.finishTransaction(() => true)
	}

	return {
		init,
		get db() {
			return initialDb
		},
		get tables() {
			return tables
		},
		get readers() {
			return getReaders()
		},
		execute,
		commit,
		rollback,
	}
}

export type TinybaseUow = ReturnType<typeof useTinybaseUow>
export const uow = useTinybaseUow()
