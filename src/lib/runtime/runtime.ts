import type { Store } from 'tinybase/with-schemas'
import { getReadingTables, type TinybaseSchema } from '#lib/adapters/tinybase'
import { createUow } from '#lib/services/uow'

export function createRuntime(store: Store<TinybaseSchema>, persist?: () => Promise<unknown>) {
	const tables = getReadingTables(store)
	return { uow: createUow(store, tables, persist) }
}
