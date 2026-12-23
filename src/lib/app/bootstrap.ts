import type * as domain from '#lib/domain'
import * as dictionarySchema from '#lib/adapters/dictionary/schema'
import * as lazyDictionaryRepository from '#lib/adapters/dictionary/lazyDictionaryRepository'
import * as readerRepository from '#lib/adapters/reading/readerRepository'
import * as reactiveTables from '#lib/adapters/reading/reactiveTables'
import * as readingSchema from '#lib/adapters/reading/schema'
import * as tinybaseTransaction from '#lib/adapters/store/tinybaseTransaction'
import * as dictionaryConfig from '#lib/adapters/dictionary/config'
import type { DictionarySeedConfig } from '#lib/adapters/dictionary/config'
import * as services from '#lib/services'
import * as unitOfWork from '#lib/services/unitOfWork'

export interface BootstrapOptions {
	user: domain.User
	languages: readonly domain.Language[]
	readingDatabaseName?: string
	dictionaryDatabaseNameFor?: (languageCode: string) => string
	dictionarySeeds?: readonly DictionarySeedConfig[]
}

export async function bootstrap({
	user,
	languages,
	readingDatabaseName,
	dictionaryDatabaseNameFor,
	dictionarySeeds,
}: BootstrapOptions) {
	const seedConfigs =
		dictionarySeeds ??
		languages.map((language) => {
			const config = dictionaryConfig.findDictionaryConfig(language.code)
			if (!config) {
				throw new Error(`Missing dictionary seed configuration for language: ${language.code}`)
			}
			return config
		})

	const { store, persist } = await readingSchema.openReadingStore({
		databaseName: readingDatabaseName,
		defaults: { user, languages },
	})
	const readers = readerRepository.createReaderRepository(
		store,
		reactiveTables.createReactiveReadingTables(store),
	)
	const dictionaries = lazyDictionaryRepository.createLazyDictionaryRepository(async (language) => {
		const config = seedConfigs.find((seedConfig) => seedConfig.language === language.code)
		if (!config) {
			throw new Error(`Missing dictionary seed configuration for language: ${language.code}`)
		}
		const databaseName = dictionaryDatabaseNameFor?.(language.code)
		const { store: dictionaryStore } = await dictionarySchema.openDictionaryStore({
			databaseName,
			seed: config,
		})
		return dictionaryStore
	})
	const currentUow = unitOfWork.createUnitOfWork({
		transaction: tinybaseTransaction.createTinybaseTransaction(store),
		readers,
		persist,
	})
	const service = services.createServices({ uow: currentUow, dictionaries })

	return { services: service }
}
