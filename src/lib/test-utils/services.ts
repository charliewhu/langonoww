import * as dictionarySchema from '#lib/adapters/dictionary/schema'
import * as dictionaryRepository from '#lib/adapters/dictionary/dictionaryRepository'
import * as readingSchema from '#lib/adapters/reading/schema'
import type * as domain from '#lib/domain'
import { createServices } from '#lib/services'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'
import { createTestUow, testReadingDefaults } from '#lib/test-utils/uow'

export function createTestServices({
	user = testReadingDefaults.user,
	store = readingSchema.createReadingStoreWithSchema(),
	dictionaryStore = dictionarySchema.createDictionaryStoreWithSchema(),
	persist,
	dictionarySeed = createSpanishDictionarySeed(),
}: {
	user?: domain.User
	store?: readingSchema.ReadingStore
	dictionaryStore?: dictionarySchema.DictionaryStore
	persist?: () => Promise<unknown>
	dictionarySeed?: ReturnType<typeof createSpanishDictionarySeed> | null
} = {}) {
	if (dictionarySeed) dictionarySchema.seedDictionary(dictionaryStore, dictionarySeed)

	const uowContext = createTestUow(store, dictionaryStore, persist)
	const dictionaries = dictionaryRepository.createDictionaryRepository(dictionaryStore)
	const services = createServices({ user, uow: uowContext.uow, dictionaries })

	return { ...uowContext, dictionaries, services }
}
