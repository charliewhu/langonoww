import { openPersistedStore } from '#lib/adapters/db'
import { TinybaseDictionaryRepository } from '#lib/adapters/dictionaryRepository'
import type { DictionarySeed } from '#lib/adapters/dictionaryStore'
import { TinybaseRepository } from '#lib/adapters/repository'
import { createReactiveReadingTables } from '#lib/adapters/tinybase'
import { createUow } from '#lib/adapters/uow'
import { createServices } from '#lib/services'
import { appDictionarySeedConfig, appReadingDefaults } from './defaults'

export interface BootstrapOptions {
	readingDatabaseName?: string
	dictionaryDatabaseName?: string
	dictionarySeedVersion?: number
	loadDictionarySeed?: () => Promise<DictionarySeed>
}

export async function bootstrap({
	readingDatabaseName,
	dictionaryDatabaseName,
	dictionarySeedVersion,
	loadDictionarySeed,
}: BootstrapOptions = {}) {
	const { store, dictionaryStore, persist } = await openPersistedStore({
		readingDatabaseName,
		dictionaryDatabaseName,
		readingDefaults: appReadingDefaults(),
		dictionaryLanguage: appDictionarySeedConfig.language,
		dictionarySeedVersion: dictionarySeedVersion ?? appDictionarySeedConfig.seedVersion,
		loadDictionarySeed: loadDictionarySeed ?? appDictionarySeedConfig.loadSeed,
	})
	const readers = new TinybaseRepository(store, createReactiveReadingTables(store))
	const dictionaries = new TinybaseDictionaryRepository(dictionaryStore)
	const uow = createUow({ store, readers, persist })
	const services = createServices({ uow, dictionaries })

	return { services }
}
