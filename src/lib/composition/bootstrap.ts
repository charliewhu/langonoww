import { openPersistedStore } from '#lib/adapters/db'
import type { DictionarySeed } from '#lib/adapters/dictionaryStore'
import { createRuntime } from '#lib/runtime/runtime'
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
	const runtime = createRuntime(store, dictionaryStore, persist)
	const services = createServices({ uow: runtime.uow, dictionaries: runtime.dictionaries })

	return { services, uow: runtime.uow }
}
