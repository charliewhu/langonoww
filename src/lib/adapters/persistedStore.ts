import type { ReadingDefaults } from './readingStore'
import type { DictionarySeed, DictionarySeedEntry } from './dictionaryStore'
import { openDictionaryStore } from './dictionaryStore'
import { openReadingStore } from './readingStore'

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
	const [{ store, persist }, { store: dictionaryStore }] = await Promise.all([
		openReadingStore({ databaseName: readingDatabaseName, defaults: readingDefaults }),
		openDictionaryStore({
			databaseName: dictionaryDatabaseName,
			language: dictionaryLanguage,
			seedVersion: dictionarySeedVersion,
			loadSeed: loadDictionarySeed,
		}),
	])

	return { store, dictionaryStore, persist }
}
