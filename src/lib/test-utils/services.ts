import type { DictionarySeed, DictionaryStore, ReadingStore } from '#lib/adapters/db'
import {
	createDictionaryStoreWithSchema,
	createStoreWithSchema,
	seedDictionary,
} from '#lib/adapters/db'
import { TinybaseDictionaryRepository } from '#lib/adapters/dictionaryRepository'
import { createServices } from '#lib/services'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'
import { createTestUow } from '#lib/test-utils/uow'

export function createTestServices({
	store = createStoreWithSchema(),
	dictionaryStore = createDictionaryStoreWithSchema(),
	persist,
	dictionarySeed = createSpanishDictionarySeed(),
}: {
	store?: ReadingStore
	dictionaryStore?: DictionaryStore
	persist?: () => Promise<unknown>
	dictionarySeed?: DictionarySeed | null
} = {}) {
	if (dictionarySeed) seedDictionary(dictionaryStore, dictionarySeed)

	const uowContext = createTestUow(store, dictionaryStore, persist)
	const dictionaries = new TinybaseDictionaryRepository(dictionaryStore)
	const services = createServices({ uow: uowContext.uow, dictionaries })

	return { ...uowContext, dictionaries, services }
}
