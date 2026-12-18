import type { DictionaryStore, ReadingStore } from '#lib/adapters/db'
import { TinybaseDictionaryRepository } from '#lib/adapters/dictionaryRepository'
import { TinybaseRepository } from '#lib/adapters/repository'
import { createReactiveReadingTables } from '#lib/adapters/tinybase'
import { createUow } from '#lib/adapters/uow'

export function createRuntime(
	store: ReadingStore,
	dictionaryStore: DictionaryStore,
	persist?: () => Promise<unknown>,
) {
	const readers = new TinybaseRepository(store, createReactiveReadingTables(store))
	const dictionaries = new TinybaseDictionaryRepository(dictionaryStore)
	return {
		uow: createUow({ store, readers, dictionaries, persist }),
		readers,
		dictionaries,
	}
}
