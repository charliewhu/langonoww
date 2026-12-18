import type { Store } from 'tinybase/with-schemas'
import { TinybaseDictionaryRepository } from '#lib/adapters/dictionaryRepository'
import { TinybaseRepository } from '#lib/adapters/repository'
import { createReactiveReadingTables, type TinybaseSchema } from '#lib/adapters/tinybase'
import { createUow } from '#lib/services/uow'

export function createRuntime(store: Store<TinybaseSchema>, persist?: () => Promise<unknown>) {
	const readers = new TinybaseRepository(store, createReactiveReadingTables(store))
	const dictionaries = new TinybaseDictionaryRepository(store)
	return { uow: createUow({ store, readers, dictionaries, persist }) }
}
