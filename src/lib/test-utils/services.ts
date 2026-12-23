import * as dictionarySchema from '#lib/adapters/dictionary/schema'
import * as dictionaryRepository from '#lib/adapters/dictionary/dictionaryRepository'
import * as readingSchema from '#lib/adapters/reading/schema'
import type * as domain from '#lib/domain'
import type { ISyncStatus } from '#lib/services/ports'
import { createServices } from '#lib/services'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'
import { createTestUow, testUser } from '#lib/test-utils/uow'

export function createTestServices({
	user = testUser,
	store = readingSchema.createReadingStoreWithSchema(),
	dictionaryStore = dictionarySchema.createDictionaryStoreWithSchema(),
	save,
	dictionarySeed = createSpanishDictionarySeed(),
	sync,
}: {
	user?: domain.User
	store?: readingSchema.ReadingStore
	dictionaryStore?: dictionarySchema.DictionaryStore
	save?: () => Promise<unknown>
	dictionarySeed?: ReturnType<typeof createSpanishDictionarySeed> | null
	sync?: ISyncStatus
} = {}) {
	if (dictionarySeed) dictionarySchema.seedDictionary(dictionaryStore, dictionarySeed)

	const uowContext = createTestUow(store, dictionaryStore, save)
	const dictionaries = dictionaryRepository.createDictionaryRepository(dictionaryStore)
	const services = createServices({ user, uow: uowContext.uow, dictionaries, sync })

	return { ...uowContext, dictionaries, services }
}
