import * as db from '#lib/adapters/db'
import * as dictionaryRepository from '#lib/adapters/dictionaryRepository'
import type { DictionarySeedConfig } from '#lib/dictionary/config'
import * as repository from '#lib/adapters/repository'
import * as tinybase from '#lib/adapters/tinybase'
import * as uow from '#lib/adapters/uow'
import * as services from '#lib/services'
import * as defaults from '#lib/composition/defaults'

export interface BootstrapOptions {
	readingDatabaseName?: string
	dictionaryDatabaseNameFor?: (languageCode: string) => string
	dictionarySeeds?: readonly DictionarySeedConfig[]
}

export async function bootstrap({
	readingDatabaseName,
	dictionaryDatabaseNameFor,
	dictionarySeeds,
}: BootstrapOptions = {}) {
	const { store, persist } = await db.openReadingStore({
		databaseName: readingDatabaseName,
		defaults: defaults.appReadingDefaults(),
	})
	const readers = new repository.TinybaseRepository(
		store,
		tinybase.createReactiveReadingTables(store),
	)
	const seedConfigs = dictionarySeeds ?? defaults.appDictionarySeedConfigs
	const dictionaries = new dictionaryRepository.LazyDictionaryRepository(async (language) => {
		const config = seedConfigs.find((seedConfig) => seedConfig.language === language.code)
		if (!config) {
			throw new Error(`Missing dictionary seed configuration for language: ${language.code}`)
		}
		const databaseName = dictionaryDatabaseNameFor?.(language.code)
		const { store: dictionaryStore } = await db.openDictionaryStore({
			databaseName,
			seed: config,
		})
		return dictionaryStore
	})
	const currentUow = uow.createUow({ store, readers, persist })
	const service = services.createServices({ uow: currentUow, dictionaries })

	return { services: service }
}
