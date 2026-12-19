import { TinybaseDictionaryRepository } from '#lib/adapters/dictionaryRepository'
import {
	createDictionaryStoreWithSchema,
	createStoreWithSchema,
	seedDefaults,
} from '#lib/adapters/db'
import { TinybaseRepository } from '#lib/adapters/repository'
import { createUow } from '#lib/adapters/uow'
import { appReadingDefaults } from '#lib/composition/defaults'

export function createTestUow(
	store = createStoreWithSchema(),
	dictionaryStore = createDictionaryStoreWithSchema(),
	persist?: () => Promise<unknown>,
) {
	seedDefaults(store, appReadingDefaults())
	const readers = new TinybaseRepository(store)
	const dictionaries = new TinybaseDictionaryRepository(dictionaryStore)
	return { store, dictionaryStore, uow: createUow({ store, readers, dictionaries, persist }) }
}
