import type { ReadingDefaults } from '#lib/adapters/readingStore'
import type { DictionarySeed, DictionarySeedEntry } from '#lib/adapters/dictionaryStore'
import type { DictionarySeedConfig } from '#lib/dictionary/config'
import * as dictionaryStore from '#lib/adapters/dictionaryStore'
import * as readingStore from '#lib/adapters/readingStore'

export type { DictionarySeed, DictionarySeedEntry, ReadingDefaults }

export interface OpenPersistedStoreOptions {
	readingDatabaseName?: string
	dictionaryDatabaseName?: string
	readingDefaults: ReadingDefaults
	dictionarySeeds: readonly DictionarySeedConfig[]
}

export async function openPersistedStore({
	readingDatabaseName,
	dictionaryDatabaseName,
	readingDefaults,
	dictionarySeeds,
}: OpenPersistedStoreOptions) {
	const [{ store, persist }, { store: currentDictionaryStore }] = await Promise.all([
		readingStore.openReadingStore({ databaseName: readingDatabaseName, defaults: readingDefaults }),
		dictionaryStore.openDictionaryStore({
			databaseName: dictionaryDatabaseName,
			seeds: dictionarySeeds,
		}),
	])

	return { store, dictionaryStore: currentDictionaryStore, persist }
}
