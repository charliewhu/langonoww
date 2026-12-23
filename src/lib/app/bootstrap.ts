import type * as domain from '#lib/domain'
import * as catalogue from '#lib/catalogue/languages'
import * as dictionarySeed from '#lib/adapters/dictionary/seed'
import * as adapterUnitOfWork from '#lib/adapters/unitOfWork'
import * as dictionarySchema from '#lib/adapters/dictionary/schema'
import * as lazyDictionaryRepository from '#lib/adapters/dictionary/lazyDictionaryRepository'
import * as readerRepository from '#lib/adapters/reading/readerRepository'
import * as reactiveTables from '#lib/adapters/reading/reactiveTables'
import * as readingSchema from '#lib/adapters/reading/schema'
import * as services from '#lib/services'

export interface BootstrapOptions {
	user: domain.User
	readingDatabaseName?: string
	dictionaryDatabaseNameFor?: (languageCode: string) => string
	dictionarySeeds?: readonly dictionarySchema.DictionarySeedSpec[]
}

export async function bootstrap({
	user,
	readingDatabaseName,
	dictionaryDatabaseNameFor,
	dictionarySeeds,
}: BootstrapOptions) {
	const seedSpecs =
		dictionarySeeds ??
		catalogue.supportedLanguageEntries().map((entry) => ({
			language: entry.code,
			version: entry.seedVersion,
			loadSeed: () => dictionarySeed.loadDictionarySeed(entry.code),
		}))

	const connection =
		readingDatabaseName === undefined
			? await readingSchema.openReadingStore()
			: await readingSchema.openReadingStoreAtDatabase(readingDatabaseName)
	const { store } = connection
	const readers = readerRepository.createReaderRepository(
		store,
		reactiveTables.createReactiveReadingTables(store),
	)
	const dictionaries = lazyDictionaryRepository.createLazyDictionaryRepository(async (language) => {
		const spec = seedSpecs.find((seedSpec) => seedSpec.language === language.code)
		if (!spec) {
			throw new Error(`Missing dictionary seed configuration for language: ${language.code}`)
		}
		const databaseName = dictionaryDatabaseNameFor?.(language.code)
		const { store: dictionaryStore } = await dictionarySchema.openDictionaryStore({
			databaseName,
			seed: spec,
		})
		return dictionaryStore
	})
	const currentUow = adapterUnitOfWork.createUnitOfWork({ connection, readers })
	const service = services.createServices({ user, uow: currentUow, dictionaries })

	return { services: service }
}
