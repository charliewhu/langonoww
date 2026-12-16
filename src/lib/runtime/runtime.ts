import type { Store } from 'tinybase/with-schemas'
import { getTables, type TinybaseSchema } from '#lib/adapters/tinybase'
import { createUow } from '#lib/services/uow'

export function createRuntime(store: Store<TinybaseSchema>) {
	const tables = getTables(store)
	return { uow: createUow(store, tables) }
}
