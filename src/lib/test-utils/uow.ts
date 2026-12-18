import { TinybaseDictionaryRepository } from '#lib/adapters/dictionaryRepository'
import { createStoreWithSchema, seedDefaults } from '#lib/adapters/db'
import { TinybaseRepository } from '#lib/adapters/repository'
import { createUow } from '#lib/services/uow'

export function createTestUow(store = createStoreWithSchema(), persist?: () => Promise<unknown>) {
	seedDefaults(store)
	const readers = new TinybaseRepository(store)
	const dictionaries = new TinybaseDictionaryRepository(store)
	return { store, uow: createUow({ store, readers, dictionaries, persist }) }
}
