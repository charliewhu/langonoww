import * as db from '#lib/adapters/db'
import * as dictionaryRepository from '#lib/adapters/dictionaryRepository'
import type { DictionarySeed } from '#lib/adapters/dictionaryStore'
import * as repository from '#lib/adapters/repository'
import * as tinybase from '#lib/adapters/tinybase'
import * as uow from '#lib/adapters/uow'
import * as services from '#lib/services'
import * as defaults from '#lib/composition/defaults'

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
	const { store, dictionaryStore, persist } = await db.openPersistedStore({
		readingDatabaseName,
		dictionaryDatabaseName,
		readingDefaults: defaults.appReadingDefaults(),
		dictionaryLanguage: defaults.appDictionarySeedConfig.language,
		dictionarySeedVersion: dictionarySeedVersion ?? defaults.appDictionarySeedConfig.seedVersion,
		loadDictionarySeed: loadDictionarySeed ?? defaults.appDictionarySeedConfig.loadSeed,
	})
	const readers = new repository.TinybaseRepository(
		store,
		tinybase.createReactiveReadingTables(store),
	)
	const dictionaries = new dictionaryRepository.TinybaseDictionaryRepository(dictionaryStore)
	const currentUow = uow.createUow({ store, readers, persist })
	const service = services.createServices({ uow: currentUow, dictionaries })

	return { services: service }
}
