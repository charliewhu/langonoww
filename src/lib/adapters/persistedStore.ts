import type { SpanishDictionarySeed } from '#lib/dictionary/conversion'
import { openDictionaryStore } from './dictionaryStore'
import { openReadingStore } from './readingStore'

export interface OpenPersistedStoreOptions {
	readingDatabaseName?: string
	dictionaryDatabaseName?: string
	seedVersion?: number
	loadSeed?: () => Promise<SpanishDictionarySeed>
}

export async function openPersistedStore({
	readingDatabaseName,
	dictionaryDatabaseName,
	seedVersion,
	loadSeed,
}: OpenPersistedStoreOptions = {}) {
	const [{ store, persist }, { store: dictionaryStore }] = await Promise.all([
		openReadingStore({ databaseName: readingDatabaseName }),
		openDictionaryStore({ databaseName: dictionaryDatabaseName, seedVersion, loadSeed }),
	])

	return { store, dictionaryStore, persist }
}
