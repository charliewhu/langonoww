import type { ReadingDefaults } from './readingStore'
import type { DictionarySeed, DictionarySeedEntry } from './dictionaryStore'
import * as dictionaryStore from './dictionaryStore'
import * as readingStore from './readingStore'

export type { DictionarySeed, DictionarySeedEntry, ReadingDefaults }

export interface OpenPersistedStoreOptions {
	readingDatabaseName?: string
	dictionaryDatabaseName?: string
	readingDefaults: ReadingDefaults
	dictionaryLanguage: string
	dictionarySeedVersion: number
	loadDictionarySeed: () => Promise<DictionarySeed>
}

export async function openPersistedStore({
	readingDatabaseName,
	dictionaryDatabaseName,
	readingDefaults,
	dictionaryLanguage,
	dictionarySeedVersion,
	loadDictionarySeed,
}: OpenPersistedStoreOptions) {
	const [{ store, persist }, { store: currentDictionaryStore }] = await Promise.all([
		readingStore.openReadingStore({ databaseName: readingDatabaseName, defaults: readingDefaults }),
		dictionaryStore.openDictionaryStore({
			databaseName: dictionaryDatabaseName,
			language: dictionaryLanguage,
			seedVersion: dictionarySeedVersion,
			loadSeed: loadDictionarySeed,
		}),
	])

	return { store, dictionaryStore: currentDictionaryStore, persist }
}
